// The site's turning objects made small, positions quantized and packed: node research/ob_compress.mjs <out folder> <in.glb...>
//   npm i @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS,EXTMeshoptCompression} from '@gltf-transform/extensions';
import {dedup,prune,weld,quantize,reorder} from '@gltf-transform/functions';
import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer';
import {basename,join} from 'path';
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready]);
const [,,out,...files]=process.argv,io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
for(const f of files){const d=await io.read(f);await d.transform(dedup(),weld(),quantize({quantizePosition:14,quantizeNormal:10,quantizeTexcoord:12}),reorder({encoder:MeshoptEncoder}),prune());
 d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});await io.write(join(out,basename(f)),d)}
