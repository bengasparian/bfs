// Every man has his own bones. From his height and weight come the measures men of that size really have (ANSUR II, frame_data.js): how wide
// his shoulder joints sit, how long his upper arm, forearm, thigh and shin are, how thick his neck, arms, chest, waist, hips and legs.
// The model stays the pattern its uniform was cut on. What changes is where his joints rest and, in each joint's resting matrix, how the
// part of him that hangs on it is stretched. So body, cloth, pads and shadow are reshaped together, stripes and numbers stay where they
// were sewn, the recorded moves (which only turn joints) fit everybody, and it costs nothing to draw.
import * as THREE from 'three';
import {FIT,CAN} from './frame_data.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
// what men this tall (cm) and this heavy (kg) measure, in centimetres
export function measures(h,kg){const M={};for(const k in FIT)M[k]=FIT[k][0]+FIT[k][1]*h+FIT[k][2]*kg;
 // between the joints themselves (a tape goes from bone end to bone end): the shoulder joint sits under and inside the tip of the shoulder,
 // the upper arm turns about a point lower than where the tape starts, and the hip joints lie well inside the hips
 M.sjc=M.biacromial*.44;M.ua=M.upper*.846;M.fa=M.fore;M.hjc=M.hipW*.258;M.sy=M.acromion-4.4;M.hy=M.troch+1.6;M.ky=M.knee+.9;return M}
/* where his joints rest and how each part is stretched. P: the pattern's joints (metres, 1.80 m tall), sport: which pattern, h: cm, kg.
   Everything is worked out at 1.80 m, because the whole man is then scaled to his height. fat: how much of his weight is not muscle (0..1):
   it goes to the waist instead of the arms. The men who were measured are soldiers, about a fifth fat; a trained athlete of the same weight
   has a smaller waist and more on his arms, chest and thighs */
export function frameOf(P,sport,h,kg,fat=.12,b={}){const M=measures(h,kg),k=h/180,C=CAN[sport]||CAN.base||Object.values(CAN)[0],m=x=>x/k/100,u=[b.muscle??.5,b.weight??0,b.neck??.5,b.limb??0],
  // what the muscles drawn over the pattern (cloth.js, bodyAmt) already add to each measure, in centimetres: it comes off, so the sum is right
  add={neck:6.9*u[2],biceps:6.9*u[0]+7.5*u[1]+3.8*u[3],forearm:5*u[0]+3.8*u[3],thigh:5.3*u[0]+12.6*u[1]+3.1*u[3],calf:3.4*u[0]+5.7*u[1]+3.1*u[3],chestW:2.6*u[0]+1.2*u[1],chestD:2.2*u[0]+2.4*u[1],waistW:3.6*u[1],waistD:7*u[1],hipW:2*u[1],hipD:3*u[1]},
  r=(q,lo=.70,hi=1.6)=>clamp((M[q]/k-(add[q]||0))/C[q],lo,hi),J={},S={};
 const lean=clamp((.22-fat)*.9,-.12,.13),G={neck:r('neck'),arm:r('biceps')*(1+lean*.55),fore:r('forearm')*(1+lean*.3),thigh:r('thigh')*(1+lean*.2),calf:r('calf'),cw:r('chestW')*(1+lean*.25),cd:r('chestD'),ww:r('waistW')*(1-lean),wd:r('waistD')*(1-lean),hw:r('hipW'),hd:r('hipD'),hand:clamp(M.hand/k/19.4,.85,1.2),foot:clamp(M.foot/k/27.6,.85,1.2),head:clamp(M.head/k/57.5,.86,1.08)};
 for(const n in P)J[n]=P[n].clone();
 // the trunk, from the hips to the base of the neck
 const hy0=P.LeftUpLeg.y,sy0=P.LeftArm.y,hy=m(M.hy),sy=m(M.sy),yk=(sy-hy)/(sy0-hy0),Y=y=>y<=hy0?hy+(y-hy0):y<=sy0?hy+(y-hy0)*yk:sy+(y-sy0);
 const top=(C.top||176.8)/100,headY=1.79-(top-P.Head.y)*G.head,neckY=mix(Y(P.Neck.y),headY-(P.Head.y-P.Neck.y),.55);
 for(const n of ['Hips','Spine','Spine1','Spine2'])if(J[n])J[n].y=Y(P[n].y);J.Neck.y=neckY;J.Head.y=headY;if(J.HeadTop_End)J.HeadTop_End.y=headY+(P.HeadTop_End.y-P.Head.y)*G.head;
 for(const sd of ['Left','Right']){const o=sd==='Left'?1:-1,A=J[sd+'Arm'],F=J[sd+'ForeArm'],H=J[sd+'Hand'];if(J[sd+'Shoulder']){J[sd+'Shoulder'].y=Y(P[sd+'Shoulder'].y);J[sd+'Shoulder'].x*=mix(1,m(M.sjc)/Math.abs(P[sd+'Arm'].x),.6)}
  A.x=o*m(M.sjc);A.y=sy;const dir=(a,b)=>P[b].clone().sub(P[a]).normalize();F.copy(A).addScaledVector(dir(sd+'Arm',sd+'ForeArm'),m(M.ua));H.copy(F).addScaledVector(dir(sd+'ForeArm',sd+'Hand'),m(M.fa));
  for(const n in P)if(n.startsWith(sd+'Hand')&&n!==sd+'Hand')J[n].copy(P[n]).sub(P[sd+'Hand']).multiplyScalar(G.hand).add(H);
  const ul=J[sd+'UpLeg'],lg=J[sd+'Leg'],ft=J[sd+'Foot'];ul.x=o*m(M.hjc);ul.y=hy;lg.x=o*mix(m(M.hjc),Math.abs(P[sd+'Leg'].x),.25);lg.y=m(M.ky);ft.x=lg.x;
  for(const n of ['ToeBase','Toe_End'])if(J[sd+n]){J[sd+n].x=ft.x+(P[sd+n].x-P[sd+'Foot'].x);J[sd+n].z=ft.z+(P[sd+n].z-P[sd+'Foot'].z)*G.foot}}
 // how each part is stretched: along it, across it, front to back
 const len=(a,b)=>J[a].distanceTo(J[b])/P[a].distanceTo(P[b]);
 const cs=mix(G.cw,m(M.sjc)/P.LeftArm.x,.5);/* up at the armpits the chest goes with the shoulder joints */S.Hips=[G.hw,yk,G.hd];S.Spine=[mix(G.ww,G.hw,.35),yk,mix(G.wd,G.hd,.35)];S.Spine1=[mix(G.ww,G.cw,.5),yk,mix(G.wd,G.cd,.5)];S.Spine2=[cs,yk,G.cd];S.Neck=[G.neck,(J.Head.y-J.Neck.y)/(P.Head.y-P.Neck.y),G.neck];S.Head=[1,1,1];
 for(const sd of ['Left','Right']){const sx=(m(M.sjc)-Math.abs(J[sd+'Shoulder']?J[sd+'Shoulder'].x:0))/(Math.abs(P[sd+'Arm'].x)-Math.abs(P[sd+'Shoulder']?P[sd+'Shoulder'].x:0)),dl=mix(G.arm,G.cd,.4);S[sd+'Shoulder']=[sx,dl,dl];
  S[sd+'Arm']=[len(sd+'Arm',sd+'ForeArm'),G.arm,G.arm];S[sd+'ForeArm']=[len(sd+'ForeArm',sd+'Hand'),G.fore,G.fore];S[sd+'UpLeg']=[G.thigh,len(sd+'UpLeg',sd+'Leg'),G.thigh];S[sd+'Leg']=[G.calf,len(sd+'Leg',sd+'Foot'),G.calf];S[sd+'Foot']=S[sd+'ToeBase']=S[sd+'Toe_End']=[mix(1,G.foot,.6),1,G.foot];
  for(const n in P)if(n.startsWith(sd+'Hand'))S[n]=[G.hand,G.hand,G.hand]}
 return {J,S,M,G,legK:hy/hy0,h,kg}}
/* put it on a freshly cloned model. bones: by short name, P0/T0: where each rests in the world and how it is turned, before anything moved */
export function build(model,bones,P0,T0,F){const {J,S}=F,q=new THREE.Quaternion(),v=new THREE.Vector3(),s=new THREE.Vector3(),W={},one=new THREE.Vector3(1,1,1),A=new THREE.Matrix4(),T=new THREE.Matrix4(),U=new THREE.Matrix4();
 for(const n in bones){const b=bones[n],pn=b.parent&&b.parent.isBone?b.parent.name.replace(/^mixamorig:?/,''):null;if(!pn||!J[n]||!J[pn])continue;b.parent.getWorldScale(s);v.subVectors(J[n],J[pn]).applyQuaternion(q.copy(T0[pn]).invert()).divide(s);b.position.copy(v)}
 { // the hips hang from the model itself
  const b=bones.Hips;b.parent.updateWorldMatrix(true,false);b.position.copy(b.parent.worldToLocal(v.copy(J.Hips)))}
 const seen=new Set();model.updateMatrixWorld(true);model.traverse(n=>{if(!n.isSkinnedMesh||seen.has(n.skeleton))return;const k=n.skeleton;seen.add(k);n.updateWorldMatrix(true,false);const bind=n.bindMatrix;
  // what a point of the pattern goes through: stretched about the joint it hangs on, moved to where that joint now rests, then carried by the bone
  k.boneInverses=k.bones.map((b,i)=>{const nm=b.name.replace(/^mixamorig:?/,''),p=P0[nm],j=J[nm];if(!p||!j)return k.boneInverses[i].clone();const z=S[nm]||[1,1,1];T.makeTranslation(-p.x,-p.y,-p.z);A.makeScale(...z);U.makeTranslation(j.x,j.y,j.z);
   const M=U.multiply(A).multiply(T);b.matrixWorld.decompose(v,q,s);const inv=b.matrixWorld.clone().invert();return inv.multiply(M)});k.computeBoneTexture&&k.boneTexture&&k.boneTexture.dispose();k.boneTexture=null});return F}
// a man's weight when nobody has said: men of his height and sport (listed heights and weights of professionals by position, rounded)
export const KG={basketball:h=>99+(h-198)*1.25,soccer:h=>76.5+(h-181)*.85,football:h=>97+(h-187)*1.5,hockey:h=>91+(h-186)*.95,baseball:h=>95+(h-187)*1.0,boxing:h=>78+(h-180)*1.3,goalie:h=>90+(h-188)*.9,base:h=>82+(h-180)*.9};
