// Impact frames and pixel filters: one stepped post-process pass at the very end of the composer (off, and free,
// unless something asks for it).
//   impact frame  the anime's colour-shifted freeze frame (an affectionate homage to a famous manga's impact panels):
//                 the frame freezes and flips into a bold two- or three-tone palette picked per moment (purple /
//                 magenta / gold, teal / cyan / lime...): flat posterised bands read from a softened copy of the frame
//                 (its own mip chain, so the bands are big clean shapes, never dither or texture noise), relative to the
//                 frame's own mean brightness (so a dark shop and a sunny lane both split well), with hard ink lines
//                 found from the depth buffer (silhouettes and creases: depth jumps and its curvature) when it was
//                 grabbed. Stepped like a cut: a paper-white ink panel for a frame, a frame inverted, then the palette
//                 (flipping between the moment's palettes), a stepped shake, and out in a three-step diagonal wipe.
//                 The speed lines and the spiky frame are pixel sprites on the overlay (src/jojo/panel.js).
//   filters       the photo mode's looks: gekiga (1-bit ink and screentone), game pocket (four greens), Shōwa print
//                 (sepia, stepped vignette), chunky pixel colour, negative, and the impact look itself.
//   const fx = new Impact(game);  fx.frame({ at: Vector3 | [x, y] (0..1, y down), dur, lines: 'radial' | 'side' |
//     'diag' | 'none', palette, freeze: true, dir })   fx.filter('gekiga' | ... | null)   fx.update(dt)   fx.active
//   fx.panel: the overlay (speed lines, auras, name plates; src/jojo/panel.js)
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Panel } from './panel.js';

// four inks per palette, darkest first (display colours: the pass runs after the output transform)
export const PALETTES = {
  violet: ['#140a22', '#5a2a96', '#e0489c', '#fff0c8'],
  acid: ['#081812', '#167060', '#b4e83c', '#f6ffe0'],
  blood: ['#1a0808', '#9c1c18', '#ffb428', '#fff4d8'],
  ice: ['#0a0e24', '#2a4ab0', '#58e0e8', '#f4fbff'],
  gameboy: ['#1c2c18', '#3c6a30', '#8cb04a', '#d6e8a0'],
  sepia: ['#2a160c', '#6e4424', '#b8885a', '#f2dcb0'],
  gekiga: ['#1a1418', '#1a1418', '#f2ead8', '#f2ead8'],
  neon: ['#0c0820', '#3a1878', '#ff4aa0', '#ffe080'],
};
// the impact frame's inks per moment: ink (lines and the deepest shadow), shadow, mid, light (display colours), each a
// hue-shifted set, like the anime's colour flips
export const ANIME = {
  violet: ['#12061c', '#3c1670', '#e0388a', '#ffd86a'],
  blood: ['#160408', '#7a0e26', '#ff6a2a', '#fff0a8'],
  acid: ['#041210', '#0c4a52', '#2ec4a8', '#eaff7a'],
  ice: ['#060a1e', '#1c2c8a', '#36c8f0', '#fff4c8'],
  neon: ['#0c0620', '#2a1a8a', '#ff3aa0', '#7af0ff'],
  rose: ['#1c0616', '#5a1650', '#ff5a9a', '#ffe6a8'],
  gold: ['#140a04', '#6a2a10', '#f0a020', '#fff8d0'],
};
export const FILTERS = {
  gekiga: { mode: 3, pal: 'gekiga', pix: 2, name: 'Gekiga ink' },
  impact: { mode: 7, pal: 'violet', pix: 1, name: 'Impact panel' },
  pocket: { mode: 2, pal: 'gameboy', pix: 3, name: 'Game Pocket' },
  sepia: { mode: 4, pal: 'sepia', pix: 2, name: 'Shōwa print' },
  pixel: { mode: 5, pal: 'violet', pix: 4, name: 'Big pixels' },
  neon: { mode: 2, pal: 'neon', pix: 3, name: 'Night neon' },
  negative: { mode: 6, pal: 'ice', pix: 2, name: 'Negative' },
};

const Shader = {
  uniforms: {
    tDiffuse: { value: null }, tFreeze: { value: null }, uFreeze: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) }, uPix: { value: 3 }, uMode: { value: 0 },
    uP0: { value: new THREE.Color() }, uP1: { value: new THREE.Color() }, uP2: { value: new THREE.Color() }, uP3: { value: new THREE.Color() },
    uFocus: { value: new THREE.Vector2(0.5, 0.5) }, uLines: { value: 0 }, uSeed: { value: 0 }, uClear: { value: 0.18 },
    uOff: { value: new THREE.Vector2() }, uFlash: { value: 0 }, uDir: { value: 1 },
    uInvert: { value: 0 }, uWipe: { value: 0 }, uLodMax: { value: 10 }, uBlurLod: { value: 2 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform sampler2D tFreeze; uniform float uFreeze;
    uniform vec2 uRes; uniform float uPix; uniform int uMode;
    uniform vec3 uP0; uniform vec3 uP1; uniform vec3 uP2; uniform vec3 uP3;
    uniform vec2 uFocus; uniform float uLines; uniform float uSeed; uniform float uClear; uniform vec2 uOff;
    uniform float uFlash; uniform float uDir;
    uniform float uInvert; uniform float uWipe; uniform float uLodMax; uniform float uBlurLod;
    varying vec2 vUv;
    float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
    float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
    float hash(float n) { return fract(sin(n * 12.9898 + 78.233) * 43758.5453); }
    vec3 ink(float q) { return q < 0.5 ? uP0 : q < 1.5 ? uP1 : q < 2.5 ? uP2 : uP3; }
    void main() {
      if (uMode == 7) {
        // the anime impact frame: flat bands relative to the frame's mean, read from a softened copy (a mip), ink lines
        // from the grab's alpha (depth edges), the deepest shadows inked solid
        vec2 fc = gl_FragCoord.xy + uOff;
        vec2 uv = clamp(fc / uRes, vec2(0.0), vec2(1.0));
        vec4 F = textureLod(tFreeze, uv, 0.0);
        float l = dot(textureLod(tFreeze, uv, uBlurLod).rgb, vec3(0.299, 0.587, 0.114));
        float m = max(0.05, dot(textureLod(tFreeze, vec2(0.5), uLodMax).rgb, vec3(0.299, 0.587, 0.114)));
        float k = l / m;
        float band = k < 0.74 ? 0.0 : k < 1.22 ? 1.0 : 2.0;
        if (uInvert > 0.5) band = 2.0 - band;
        vec3 col = band < 0.5 ? uP1 : band < 1.5 ? uP2 : uP3;
        if (k < 0.18 && uInvert < 0.5) col = uP0;
        if (uFlash > 0.5) col = uP3;
        if (F.a > 0.5) col = uP0;
        // the way out: a diagonal wipe in three steps (a sawtooth edge) back to the live frame
        if (uWipe > 0.5) {
          vec2 q = gl_FragCoord.xy / uRes;
          float w = q.x * 0.62 + (1.0 - q.y) * 0.38 + fract(gl_FragCoord.y / (uRes.y * 0.05)) * 0.05;
          if (w < uWipe / 3.0 * 1.06) col = texture2D(tDiffuse, vUv).rgb;
        }
        gl_FragColor = vec4(col, 1.0);
        return;
      }
      // the chunky grid: every block shows the colour at its centre
      vec2 cell = floor((gl_FragCoord.xy + uOff) / uPix);
      vec2 uv = clamp((cell + 0.5) * uPix / uRes, vec2(0.0), vec2(1.0));
      vec3 c = uFreeze > 0.5 ? texture2D(tFreeze, uv).rgb : texture2D(tDiffuse, uv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      float d = bayer4(cell);
      vec3 col;
      if (uMode == 1) {            // impact: inverted, hard contrast, four inks
        l = clamp((0.5 - l) * 1.7 + 0.5, 0.0, 1.0);
        col = ink(clamp(floor(l * 3.0 + d * 0.92), 0.0, 3.0));
      } else if (uMode == 2) {     // four-ink posterise, upright
        l = clamp((l - 0.5) * 1.35 + 0.52, 0.0, 1.0);
        col = ink(clamp(floor(l * 3.0 + d * 0.92), 0.0, 3.0));
      } else if (uMode == 3) {     // gekiga: ink, screentone in the mid tones, paper
        l = clamp((l - 0.5) * 1.5 + 0.55, 0.0, 1.0);
        float tone = step(0.5, fract((cell.x + cell.y) * 0.5)) * step(0.5, fract(cell.y * 0.5)); // a dot every 2x2
        col = l < 0.24 ? uP0 : l > 0.7 ? uP3 : (l < 0.47 ? (tone > 0.5 ? uP3 : uP0) : (d < (l - 0.47) * 4.3 ? uP3 : uP0));
      } else if (uMode == 4) {     // Shōwa print: sepia inks with a stepped vignette
        vec2 q = (cell + 0.5) * uPix / uRes - 0.5;
        float v = floor(clamp(length(q * vec2(uRes.x / uRes.y, 1.0)) * 1.6 - 0.35, 0.0, 1.0) * 3.0) / 3.0;
        l = clamp((l - 0.5) * 1.2 + 0.56 - v * 0.32, 0.0, 1.0);
        col = ink(clamp(floor(l * 3.0 + d * 0.92), 0.0, 3.0));
      } else if (uMode == 5) {     // chunky pixel colour: 5 levels a channel, dithered
        col = floor(c * 4.0 + d * 0.9) / 4.0;
      } else {                     // negative
        vec3 n = 1.0 - c;
        col = floor(n * 3.0 + d * 0.9) / 3.0;
      }
      // speed lines: bold wedges from the subject, re-inked every few frames (blocks, so the edges stair-step)
      if (uLines > 0.5 && uLines < 1.5) {
        vec2 dv = (cell + 0.5) * uPix - uFocus * uRes;
        float r = length(dv) / min(uRes.x, uRes.y);
        float a = (atan(dv.y, dv.x) / 6.2831853 + 0.5) * 110.0;
        float sec = floor(a), f = fract(a);
        float h1 = hash(sec + uSeed * 17.0), h2 = hash(sec * 1.31 + uSeed * 5.0), h3 = hash(sec * 2.17 + uSeed * 3.0);
        float w = 0.16 + 0.5 * h2;
        if (h1 > 0.42 && abs(f - 0.5) < w * 0.5 && r > uClear + h3 * 0.32) col = uP0;
      } else if (uLines > 1.5) {   // sideways streaks (a slap, a dash)
        float row = floor(cell.y / 1.0);
        float h1 = hash(row * 0.73 + uSeed * 11.0), h2 = hash(row * 1.91 + uSeed * 3.0);
        float x = uDir > 0.0 ? (cell.x * uPix) / uRes.x : 1.0 - (cell.x * uPix) / uRes.x;
        if (h1 > 0.7 && x < 0.18 + h2 * 0.45) col = h2 > 0.6 ? uP3 : uP0;
      }
      if (uFlash > 0.5) col = mix(col, uP3, 0.75);
      gl_FragColor = vec4(col, 1.0);
    }`,
};

// The ink lines: found from the scene's depth right after the scene is drawn (the post chain's later passes reuse that
// target and its depth), silhouettes from depth jumps, creases from the depth's curvature, both relative to the
// distance; nothing past 40 m, so the skyline stays clean
const EdgeShader = {
  uniforms: { tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uW: { value: 1 }, uNear: { value: 0.1 }, uFar: { value: 1000 } },
  vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDepth; uniform vec2 uRes; uniform float uW; uniform float uNear; uniform float uFar;
    varying vec2 vUv;
    float lin(vec2 uv) { float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear)); }
    void main() {
      vec2 o = uW / uRes;
      float d = lin(vUv);
      float dl = lin(vUv - vec2(o.x, 0.0)), dr = lin(vUv + vec2(o.x, 0.0)), du = lin(vUv + vec2(0.0, o.y)), dd = lin(vUv - vec2(0.0, o.y));
      float jump = max(max(abs(dl - d), abs(dr - d)), max(abs(du - d), abs(dd - d))) / d;
      float lap = abs(dl + dr + du + dd - 4.0 * d) / d;
      gl_FragColor = vec4((jump > 0.07 || lap > 0.03) && d < 40.0 ? 1.0 : 0.0);
    }`,
};
// The grab: the frame as it is, its ink lines in alpha
const GrabShader = {
  uniforms: { tDiffuse: { value: null }, tEdge: { value: null }, uHasEdge: { value: 0 } },
  vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform sampler2D tEdge; uniform float uHasEdge;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), uHasEdge > 0.5 ? texture2D(tEdge, vUv).r : 0.0);
    }`,
};

const _v = new THREE.Vector3();

export class Impact {
  constructor(game) {
    this.game = game;
    this.pass = new ShaderPass(Shader);
    this.pass.enabled = false;
    this.u = this.pass.uniforms;
    this.copy = new FullScreenQuad(new THREE.ShaderMaterial({ ...GrabShader, uniforms: THREE.UniformsUtils.clone(GrabShader.uniforms) }));
    this.edge = new FullScreenQuad(new THREE.ShaderMaterial({ ...EdgeShader, uniforms: THREE.UniformsUtils.clone(EdgeShader.uniforms), depthTest: false, depthWrite: false }));
    this.edgeRT = null; this.edgeOK = false;
    this.live = false; // grab every frame (the impact look without a freeze: the photo filter, a live frame)
    // the overlay (lines, auras, plates) sits just under the kana
    this.panel = new Panel({ camera: () => game.camera, z: 6, before: document.getElementById('kana-fx') });
    this.freezeRT = null;
    this.grab = false;
    this.fx = null; // the running impact frame
    this.filt = null; // the photo filter
    const pass = this.pass, self = this;
    const baseRender = pass.render.bind(pass);
    pass.render = function (renderer, writeBuffer, readBuffer, dt, mask) {
      const w = readBuffer.width, h = readBuffer.height;
      self.u.uRes.value.set(w, h);
      if (self.grab || self.live) {
        if (!self.freezeRT || self.freezeRT.width !== w || self.freezeRT.height !== h) {
          self.freezeRT?.dispose();
          // (mipmapped: the bands read a softened copy, the palette splits round the frame's mean)
          self.freezeRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
          self.u.uLodMax.value = Math.floor(Math.log2(Math.max(w, h)));
        }
        const U = self.copy.material.uniforms;
        U.tDiffuse.value = readBuffer.texture;
        U.tEdge.value = self.edgeRT?.texture || null; U.uHasEdge.value = self.edgeOK ? 1 : 0;
        self.edgeOK = false;
        renderer.setRenderTarget(self.freezeRT);
        self.copy.render(renderer);
        self.u.tFreeze.value = self.freezeRT.texture;
        self.u.uBlurLod.value = 2.2 + Math.log2(Math.max(1, h / 720));
        self.grab = false;
      }
      baseRender(renderer, writeBuffer, readBuffer, dt, mask);
    };
    // the pass rides at the end of every composer the renderer builds (quality changes rebuild it)
    const R = game.renderer;
    const build = R.buildComposer.bind(R);
    R.buildComposer = () => { build(); this.attach(); };
    this.attach();
  }

  attach() {
    const R = this.game.renderer, comp = R.composer;
    // the ink lines are found right after the scene (and the hands) are drawn, while its depth is still there
    const vp = R.vmPass;
    if (vp && !vp._jjEdges) {
      vp._jjEdges = true;
      const draw = vp.render.bind(vp);
      vp.render = (...a) => { draw(...a); if (this.grab || this.live) this.edges(a[0]); };
    }
    if (!comp || comp.passes.includes(this.pass)) return;
    comp.addPass(this.pass);
  }

  /** The depth edges of the frame just drawn into edgeRT (see EdgeShader). */
  edges(renderer) {
    const R = this.game.renderer, T = R.vmPass?.target, depth = T?.depthTexture;
    if (!depth) return;
    const w = T.width, h = T.height;
    if (!this.edgeRT || this.edgeRT.width !== w || this.edgeRT.height !== h) {
      this.edgeRT?.dispose();
      this.edgeRT = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    }
    const U = this.edge.material.uniforms, cam = this.game.camera;
    U.tDepth.value = depth; U.uRes.value.set(w, h); U.uW.value = Math.max(1, Math.round(R.renderer.getPixelRatio()));
    U.uNear.value = cam.near; U.uFar.value = cam.far;
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(this.edgeRT);
    this.edge.render(renderer);
    renderer.setRenderTarget(prev);
    this.edgeOK = true;
  }

  get active() { return !!this.fx; }

  setPalette(name, anime = false) {
    const P = (anime ? ANIME[name] : PALETTES[name]) || (anime ? ANIME.violet : PALETTES.violet);
    // display colours as they are (the pass runs after the output transform): no sRGB -> linear conversion
    const set = (c, h) => c.setHex(parseInt(h.slice(1), 16), THREE.LinearSRGBColorSpace);
    set(this.u.uP0.value, P[0]); set(this.u.uP1.value, P[1]); set(this.u.uP2.value, P[2]); set(this.u.uP3.value, P[3]);
  }

  /** Where a world point (or a screen fraction, y down) is, in the pass's coordinates (0..1, y up). */
  focusOf(at) {
    if (Array.isArray(at)) return [at[0], 1 - at[1]];
    if (at?.isVector3) { _v.copy(at).project(this.game.camera); if (_v.z < 1) return [_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5]; }
    return [0.5, 0.52];
  }

  /**
   * An impact frame. opts: at (the subject), dur (0.75 s), lines ('radial' | 'side' | 'diag' | 'none'), palette (a
   * name in ANIME or a list to flip through), freeze (true: the frame holds), dir (+1 / -1 for side lines), clear (the
   * calm circle round the subject, fraction of the short side), shake (art pixels). Returns a promise that resolves
   * when it ends.
   */
  frame(o = {}) {
    const pals = Array.isArray(o.palette) ? o.palette : [o.palette || 'violet', ...(o.palette2 ? [o.palette2] : [])];
    const P = ANIME[pals[0]] || ANIME.violet;
    this.u.uMode.value = 7;
    this.u.uFreeze.value = 1;
    this.u.uWipe.value = 0; this.u.uInvert.value = 0;
    this.grab = true;
    this.live = o.freeze === false;
    this.setPalette(pals[0], true);
    this.pass.enabled = true;
    this.fx?.lines?.stop(); this.fx?.res?.();
    const dur = o.dur ?? 0.75;
    // the overlay: focus lines (or streaks) in the moment's ink and light, and the shake
    const f = this.focusOf(o.at), at = [f[0], 1 - f[1]]; // (held where it was: the frame is frozen)
    const lines = o.lines === 'none' ? null : this.panel.lines({ at, kind: o.lines === 'side' ? 'side' : o.lines === 'diag' ? 'diag' : 'radial', dur: dur - 0.05, ink: P[0], light: P[3], clear: o.clear ?? 0.16, dir: o.dir ?? 1 });
    this.panel.shake(o.shake ?? 2, 0.24);
    return new Promise((res) => { this.fx = { t: 0, dur, pals, step: -1, res, shake: o.shake ?? 2, lines }; });
  }

  /** Photo mode's look (null: off). */
  filter(name) {
    this.filt = FILTERS[name] ? name : null;
    if (!this.fx) this.applyFilter();
  }

  applyFilter() {
    const F = FILTERS[this.filt];
    this.live = false;
    if (!F) { this.pass.enabled = false; return; }
    const dpr = this.game.renderer.renderer.getPixelRatio();
    this.u.uMode.value = F.mode; this.u.uPix.value = Math.max(1, Math.round(F.pix * dpr));
    this.u.uLines.value = 0; this.u.uFreeze.value = 0; this.u.uFlash.value = 0; this.u.uWipe.value = 0; this.u.uInvert.value = 0;
    this.u.uOff.value.set(0, 0); this.u.uFocus.value.set(0.5, 0.5); this.u.uClear.value = 0.22;
    // (the impact look in photo mode: the same anime bands and ink, grabbed live each frame)
    if (F.mode === 7) { this.live = true; this.u.uFreeze.value = 1; this.setPalette(F.pal, true); } else this.setPalette(F.pal);
    this.pass.enabled = true;
  }

  update(dt) {
    this.panel.update(dt);
    const F = this.fx;
    if (!F) return;
    F.t += dt;
    // stepped, like a cut: a paper-white ink panel for a frame, a frame inverted, then the palette (flipping through
    // the moment's palettes), a stepped shake for the first beat, and out in a three-step diagonal wipe
    const step = Math.floor(F.t / 0.05);
    if (step !== F.step) {
      F.step = step;
      const pi = Math.min(F.pals.length - 1, Math.floor((F.t / F.dur) * F.pals.length));
      this.setPalette(F.pals[pi], true);
      const dpr = this.game.renderer.renderer.getPixelRatio();
      const s = F.t < 0.24 ? F.shake * Math.round(2 * dpr) * (step % 2 ? 1 : -1) : 0;
      this.u.uOff.value.set(Math.round(s), step % 3 === 1 ? Math.round(Math.abs(s) * 0.5) : 0);
      this.u.uFlash.value = step === 0 ? 1 : 0;
      this.u.uInvert.value = step === 1 ? 1 : 0;
      const left = F.dur - F.t;
      this.u.uWipe.value = left < 0.15 ? Math.min(3, Math.floor((0.15 - left) / 0.05) + 1) : 0;
    }
    if (F.t >= F.dur) {
      this.fx = null;
      this.u.uOff.value.set(0, 0); this.u.uFlash.value = 0; this.u.uFreeze.value = 0; this.u.uWipe.value = 0; this.u.uInvert.value = 0;
      if (this.filt) this.applyFilter(); else { this.pass.enabled = false; this.live = false; }
      F.res();
    }
  }
}
