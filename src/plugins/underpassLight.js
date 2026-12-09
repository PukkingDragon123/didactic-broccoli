// The underpasses' bulkhead lamps (src/world/tunnelLamps.js) burn day and night: once their model has loaded, its glass
// globes are made emissive (a mask of the atlas' glass texels: light, unsaturated), so the lamps read as lit from the
// lane. Their light on the tunnel is baked into the tunnel shader (src/world/tunnelDark.js).
import * as THREE from 'three';
import { Game } from '../game/Game.js';

const GLOW = 0xffd9a8, GLOW_K = 1.5;

/** An emissive mask of a lamp atlas: its light grey / white (glass) texels, nearest-filtered like the map. */
function glassMask(map) {
  const img = map.image, w = img.width, h = img.height;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0);
  const d = cx.getImageData(0, 0, w, h), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], g = p[i + 1], b = p[i + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b), lum = (r + g + b) / 3;
    const k = hi - lo < 34 ? Math.min(1, Math.max(0, (lum - 132) / 70)) : 0;
    p[i] = p[i + 1] = p[i + 2] = Math.round(255 * k); p[i + 3] = 255;
  }
  cx.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.flipY = map.flipY; t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter; t.minFilter = map.minFilter; t.generateMipmaps = map.generateMipmaps;
  t.channel = map.channel;
  return t;
}

export function install() {
  let wait = 0, done = false;
  Game.updaters.push((g, dt) => {
    if (done || (wait -= dt) > 0) return;
    wait = 0.5;
    const im = g.garage?.town?.group?.getObjectByName('props:dc_wall_lamp');
    if (!im) return;
    // (a model prop draws with the shared material array: the lamp's own material is in the slots its geometry uses)
    const all = Array.isArray(im.material) ? im.material : [im.material];
    const mats = [...new Set(im.geometry.groups?.length ? im.geometry.groups.map((gr) => all[gr.materialIndex]) : all)].filter((m) => m?.map && 'emissive' in m);
    if (!mats.length || !mats.every((m) => m.map.image?.width)) return;
    done = true;
    for (const m of mats) {
      try {
        m.emissive.setHex(GLOW); m.emissiveMap = glassMask(m.map); m.emissiveIntensity = GLOW_K;
        m.needsUpdate = true;
      } catch (e) { console.warn('underpass lamps: no glow', e); }
    }
  });
}
