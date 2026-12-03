// Pack the bizarre homage's Blender models for the game: node art/blender/jojo/pack.mjs [<id> ...]
// Reads art/blender/toys/_build/jojo/<id>.glb + <id>.meta.json (written by art/blender/jojo/<id>.py through lib/fig.py)
// and writes public/models/jojo/<id>.glb + public/models/jojo/<id>.json (size mm, tris, clips, points, part kinds).
// The same treatment as the toy figures (art/blender/toys/pack.mjs): only the rig's own clips, channels that never move
// dropped, quantized, meshopt-compressed, the paint as lossless WebP. Faceted: split per-face normals kept as exported.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, resample, getBounds } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { webpTextures } from '../../../tools/webp-glb.mjs';
import { resolve, join } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../../..');
const BUILD = resolve(ROOT, 'art/blender/toys/_build/jojo');
const OUT = resolve(ROOT, 'public/models/jojo');
mkdirSync(OUT, { recursive: true });
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const same = (a, b, eps = 1e-4) => a.every((v, i) => Math.abs(v - b[i]) < eps);
const only = process.argv.slice(2);
const ids = only.length ? only : readdirSync(BUILD).filter((f) => f.endsWith('.meta.json')).map((f) => f.slice(0, -10));
for (const id of ids) {
  const glb = join(BUILD, id + '.glb');
  if (!existsSync(glb)) { console.error('missing', glb); process.exitCode = 1; continue; }
  const meta = JSON.parse(readFileSync(join(BUILD, id + '.meta.json'), 'utf8'));
  const doc = await io.read(glb);
  const root = doc.getRoot();
  const keep = new Set(Object.values(meta.clips || {}));
  for (const a of root.listAnimations()) if (!keep.has(a.getName())) a.dispose();
  await doc.transform(resample({ tolerance: 1e-5 }));
  for (const a of root.listAnimations()) {
    for (const ch of a.listChannels()) {
      const node = ch.getTargetNode(), path = ch.getTargetPath(), out = ch.getSampler()?.getOutput();
      if (!node || !out) continue;
      const rest = path === 'translation' ? node.getTranslation() : path === 'rotation' ? node.getRotation() : node.getScale();
      const el = [];
      let still = true;
      for (let i = 0; i < out.getCount() && still; i++) { out.getElement(i, el); if (!same(el, rest)) still = false; }
      if (still) { const s = ch.getSampler(); ch.dispose(); if (s && !s.listParents().some((p) => p.propertyType === 'AnimationChannel')) s.dispose(); }
    }
  }
  const b = getBounds(root.listScenes()[0]);
  let tris = 0;
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() || p.getAttribute('POSITION').getCount()) / 3;
  await doc.transform(dedup(), prune({ keepAttributes: true, keepLeaves: true }), reorder({ encoder: MeshoptEncoder }), quantize());
  await webpTextures(doc);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const out = join(OUT, id + '.glb');
  await io.write(out, doc);
  const info = { size: b.max.map((v, i) => +(v - b.min[i]).toFixed(2)), min: b.min.map((v) => +v.toFixed(2)), tris: Math.round(tris), clips: meta.clips || {}, pts: meta.pts || {}, mats: meta.mats || {}, kb: Math.round(statSync(out).size / 1024) };
  writeFileSync(join(OUT, id + '.json'), JSON.stringify(info) + '\n');
  console.log(id, info.tris + ' tris', info.kb + ' KB', 'size', info.size.join('x'), 'clips', Object.keys(info.clips).join(','));
}
