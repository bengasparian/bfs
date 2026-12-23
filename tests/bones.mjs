// A player's joints (web3d/bones.js) must land exactly where three.js itself would put them, whatever is asked, in whatever order:
//   node tests/bones.mjs
import {register} from 'module';
const three=new URL('../vendor/three/build/three.module.min.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,n){return s==='three'?{url:${JSON.stringify(three)},format:'module',shortCircuit:true}:n(s,c)}`),import.meta.url);
const THREE=await import('three'),{quick,pose}=await import('../web3d/bones.js');
let s=5;const rnd=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296},R=()=>rnd()*2-1;let bad=0;const ok=(c,t)=>{console.log((c?'OK   ':'BAD  ')+t);if(!c)bad++};
function man(){const scene=new THREE.Scene(),obj=new THREE.Group(),model=new THREE.Group();scene.add(obj);obj.add(model);const B=[];let q=9;const r=()=>{q=(q*1664525+1013904223)>>>0;return q/4294967296};
 for(let i=0;i<62;i++){const b=new THREE.Bone();b.position.set(r(),r(),r());(i?B[Math.floor(r()*i)]:model).add(b);B.push(b)}const inv=B.map(()=>new THREE.Matrix4());
 for(let i=0;i<4;i++){const m=new THREE.SkinnedMesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial());model.add(m);m.bind(new THREE.Skeleton(B,inv.map(x=>x.clone())),new THREE.Matrix4())}
 const cap=new THREE.Mesh();cap.position.set(1,2,3);B[7].add(cap);return {scene,obj,model,B,cap}}
const A=man(),Z=man();ok(quick(Z.obj)===1,'four parts of one body share one skeleton');ok(new Set(A.model.children.filter(m=>m.isSkinnedMesh).map(m=>m.skeleton)).size===4,'(without it there are four)');
const same=(a,b)=>a.elements.every((v,i)=>Math.abs(v-b.elements[i])<1e-9);let far=0,reads=0;const va=new THREE.Vector3(),vz=new THREE.Vector3(),qa=new THREE.Quaternion(),qz=new THREE.Quaternion();
for(let f=0;f<400;f++){const T=[R()*9,R(),R()*9],y=R()*3;for(const M of [A,Z]){M.obj.position.set(...T);M.obj.rotation.y=y}pose(true);
 for(let k=0;k<25;k++){const i=Math.floor(rnd()*62),w=Math.floor(rnd()*5),q=[R(),R(),R(),R()],j=Math.floor(rnd()*62);
  for(const M of [A,Z]){if(w<3)M.B[i].quaternion.set(...q).normalize();else if(w===3)M.B[i].position.x=q[0];else M.model.position.y=q[1];if(k%4===0)M.obj.updateMatrixWorld(true);else if(k%4===1)M.B[i].updateMatrixWorld(true)}
  A.B[j].getWorldPosition(va);Z.B[j].getWorldPosition(vz);A.B[i].getWorldQuaternion(qa);Z.B[i].getWorldQuaternion(qz);reads++;if(va.distanceTo(vz)>1e-9||Math.abs(qa.x-qz.x)+Math.abs(qa.w-qz.w)>1e-9)far++}
 pose(false);A.scene.updateMatrixWorld();Z.scene.updateMatrixWorld();if(!A.B.every((b,i)=>same(b.matrixWorld,Z.B[i].matrixWorld))||!same(A.cap.matrixWorld,Z.cap.matrixWorld))far++}
ok(far===0,`${reads} joints asked for at random moments, ${far} differ from three.js`);
const time=M=>{const t=performance.now();for(let f=0;f<600;f++){M.B[f%62].quaternion.set(R(),R(),R(),R()).normalize();for(let k=0;k<12;k++)M.obj.updateMatrixWorld(true)}return performance.now()-t};time(A);time(Z);const a=time(A),z=time(Z);
ok(z<a*.6,`a frame of posing costs ${(z/a*100).toFixed(0)}% of what it did`);
process.exit(bad?1:0);
