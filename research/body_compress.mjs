// Shrinks the player models for the games: a triangle budget for each part (more where the eye goes), animation keys that add
// nothing removed, and meshopt compression. Positions stay in metres (the uniforms are drawn by height and reach on the resting
// body, web3d/cloth.js), so they are only rounded to an eighth of a millimetre, never rescaled.
//   npm i @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer
//   node research/body_compress.mjs <in.glb> <out.glb> [share of the budget, .4 for players far from the camera]
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS,EXTMeshoptCompression,KHRMeshQuantization} from '@gltf-transform/extensions';
import {prune,dedup,weld,simplifyPrimitive,resample,quantize} from '@gltf-transform/functions';
import {MeshoptEncoder,MeshoptDecoder,MeshoptSimplifier} from 'meshoptimizer';
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready,MeshoptSimplifier.ready]);
const BUDGET={skin:99999,head:99999,lash:9999,teeth:9999,shirt:11500,pants:4500,sock:1300,shoe:5200,glove:3000,sleeve:1500,eye:280,belt:400,helmet:4200,cap:2600,mitt:3000,mask:2600,strap:500,blade:800,visor:400,pad:3200,blocker:700};
if(process.argv[2].includes('players'))Object.assign(BUDGET,{shirt:8500,pants:7000,sock:1400,glove:4600,helmet:4000,padding:1000,mask:2600,shoe:6000,pad:4200,blocker:900,mitt:3600,glove:4600,cuff:1200,cap:1800,blade:500,sleeve:2400});
const [,,src,dst,share='1']=process.argv;if(share<1)Object.assign(BUDGET,{skin:8000,head:9000});
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const d=await io.read(src);const tris=p=>p.getIndices().getCount()/3,all=()=>d.getRoot().listMeshes().flatMap(m=>m.listPrimitives()).reduce((a,p)=>a+tris(p),0),before=all();
await d.transform(dedup(),weld());
for(const m of d.getRoot().listMeshes())for(const p of m.listPrimitives()){const r=(BUDGET[m.getName()]||2000)*(m.getName()==='padding'?1:/shirt|pants|sock/.test(m.getName())?Math.min(1,share*1.35):share)/tris(p);if(r<1)simplifyPrimitive(p,{simplifier:MeshoptSimplifier,ratio:r,error:.02,lockBorder:/skin|shirt|pants/.test(m.getName())})}
await d.transform(resample({tolerance:2e-4}),prune({keepAttributes:true}),quantize({pattern:/^(NORMAL|JOINTS|WEIGHTS|TEXCOORD)/,quantizeNormal:8,quantizeWeight:8,quantizeTexcoord:12}));
const round=a=>{const x=a.getArray();for(let i=0;i<x.length;i++)x[i]=Math.round(x[i]*8192)/8192;a.setArray(x)};
for(const m of d.getRoot().listMeshes())for(const p of m.listPrimitives()){round(p.getAttribute('POSITION'));p.listTargets().forEach(t=>round(t.getAttribute('POSITION')))}
d.createExtension(KHRMeshQuantization).setRequired(true);d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.FILTER});
await io.write(dst,d);console.log(dst.split('/').pop(),before,'->',all(),'triangles',d.getRoot().listMeshes().map(m=>m.getName()+' '+tris(m.listPrimitives()[0])).join(', '));
