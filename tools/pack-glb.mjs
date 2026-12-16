// Pack a Blender-made GLB in place the way the world models ship (tools/lowpix-world.mjs, tools/import-asset.mjs):
// vertex-cache reorder, quantized attributes (KHR_mesh_quantization), meshopt compression and lossless WebP textures
// (tools/webp-glb.mjs). Geometry, UVs (world-metre UVs outside 0..1 stay float), materials and node names are kept;
// src/kit/assets.js decodes it. For the shells written straight to public/models/made (art/lowpix/world/made/tokoya.py
// int / ext); run it after every re-export.
//   node tools/pack-glb.mjs public/models/made/tokoya_int.glb [more.glb ...]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { reorder, quantize } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { statSync } from 'node:fs';
import { webpTextures } from './webp-glb.mjs';

const files = process.argv.slice(2);
if (!files.length) { console.log('usage: node tools/pack-glb.mjs <file.glb> [...]'); process.exit(1); }
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
for (const f of files) {
  const before = statSync(f).size;
  const doc = await io.read(f);
  // (no prune: it drops the UVs of materials with no texture, and the 'hd:<key>' materials get theirs at runtime)
  await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize());
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await webpTextures(doc);
  await io.write(f, doc);
  console.log(`${f}: ${(before / 1024).toFixed(0)} KB -> ${(statSync(f).size / 1024).toFixed(0)} KB`);
}
