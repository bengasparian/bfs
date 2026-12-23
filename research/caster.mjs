// One plain body for each player model, used only for his shadow: every part he wears joined into a single shape of about 1,500 triangles, so a
// shadow costs one drawing instead of ten. Run it last, on the finished models: node research/caster.mjs <in.glb> <out.glb> [triangles]
//   npm i @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {MeshoptEncoder,MeshoptDecoder,MeshoptSimplifier as S} from 'meshoptimizer';
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready,S.ready]);
const [,,src,dst,want='1500']=process.argv,io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const d=await io.read(src),R=d.getRoot();for(const n of R.listNodes())if(n.getMesh()&&n.getMesh().getName()==='caster'){n.getMesh().dispose();n.dispose()}
const SKIP=/^(eye|lash|teeth|visor|mask|strap|hair|cap)$/,P=[],J=[],W=[],I=[],at=new Map();let one=null;
for(const n of R.listNodes()){const m=n.getMesh();if(!m||SKIP.test(m.getName())||!n.getSkin())continue;one??=n;for(const p of m.listPrimitives()){const a=p.getAttribute('POSITION'),j=p.getAttribute('JOINTS_0'),w=p.getAttribute('WEIGHTS_0'),ix=p.getIndices(),re=[];const v=[],q=[],u=[];
 for(let i=0;i<a.getCount();i++){a.getElement(i,v);const k=v.map(x=>Math.round(x*700)).join();let h=at.get(k);if(h===undefined){h=P.length/3;at.set(k,h);j.getElement(i,q);w.getElement(i,u);P.push(...v);J.push(...q);const s=u.reduce((x,y)=>x+y,0)||1;W.push(...u.map(x=>x/s))}re.push(h)}
 for(let i=0;i<ix.getCount();i+=3){const f=[0,1,2].map(c=>re[ix.getScalar(i+c)]);if(f[0]!==f[1]&&f[1]!==f[2]&&f[0]!==f[2])I.push(...f)}}}
// the sloppy way is enough for a shadow, and it gets there whatever the parts look like
const pos=new Float32Array(P),idx=new Uint32Array(I),target=want*3;let [out]=S.simplify(idx,pos,3,target,.05,['Permissive']);if(out.length>target*1.5)[out]=S.simplifySloppy(idx,pos,3,null,target,.08);
const used=[...new Set(out)],to=new Map(used.map((v,i)=>[v,i])),pick=(A,n,T)=>T.from(used.flatMap(v=>A.slice(v*n,v*n+n)));
const buf=R.listBuffers()[0],acc=(a,t)=>d.createAccessor().setArray(a).setType(t).setBuffer(buf);
const w8=new Uint8Array(used.length*4);used.forEach((v,i)=>{const q=W.slice(v*4,v*4+4).map(x=>Math.round(x*255)),m=q.indexOf(Math.max(...q));q[m]+=255-q.reduce((a,b)=>a+b,0);w8.set(q,i*4)});
const pr=d.createPrimitive().setAttribute('POSITION',acc(pick(P,3,Float32Array),'VEC3')).setAttribute('JOINTS_0',acc(pick(J,4,Uint8Array),'VEC4')).setAttribute('WEIGHTS_0',acc(w8,'VEC4').setNormalized(true)).setIndices(acc(Uint16Array.from(out,v=>to.get(v)),'SCALAR'));
const node=d.createNode('caster').setMesh(d.createMesh('caster').addPrimitive(pr)).setSkin(one.getSkin());(one.getParentNode()?x=>one.getParentNode().addChild(x):x=>R.listScenes()[0].addChild(x))(node);
await io.write(dst,d);console.log(dst.split(/[\\/]/).pop(),I.length/3,'->',out.length/3,'triangles,',used.length,'points');
