// A forearm turns along its whole length, and the skin at the shoulder and the hip does not turn with the limb at all. Three helper joints a side do
// that: ArmUp and UpLegUp swing with the limb but leave its twist out, ForeArmLow takes half of the hand's. They are worked out from the joints they
// follow whenever those are drawn, so whatever moves him (a recording, a pose, a fall) moves them too.
import * as THREE from 'three';
const q=new THREE.Quaternion(),r=new THREE.Quaternion(),m=new THREE.Matrix4(),v=new THREE.Vector3(),s=new THREE.Vector3();
// how far a turn goes round an axis, in radians
const about=(a,x)=>2*Math.atan2(a.x*x.x+a.y*x.y+a.z*x.z,a.w);
const wrap=a=>a>Math.PI?a-2*Math.PI:a<-Math.PI?a+2*Math.PI:a;
export function twist(bones,skeleton,T0,P0){const inv=n=>{const i=skeleton.bones.indexOf(bones[n]);return i<0?null:skeleton.boneInverses[i]},turn=(n,o)=>{m.copy(inv(n)).invert().decompose(v,o,s);return o};
 for(const L of ['Left','Right'])for(const [h,p,c] of [['ArmUp','Arm','ForeArm'],['UpLegUp','UpLeg','Leg'],['ForeArmLow','ForeArm','Hand']]){const H=bones[L+h],P=bones[L+p],K=bones[L+c];if(!H||!P||!K)continue;
  const ax=P0[L+c].clone().sub(P0[L+p]).normalize().applyQuaternion(T0[L+p].clone().invert()),low=h==='ForeArmLow',src=low?K:P;
  // the turn that counts as none: for the limb, how it hangs in the stance the skin was made in; for the hand, how it rests on the forearm
  const zero=low?T0[L+p].clone().invert().multiply(T0[L+c]).invert():turn(P.parent.name.replace(/^mixamorig:?/,''),q).clone().invert().multiply(turn(L+p,r)).invert();
  const was=new THREE.Quaternion(9,9,9,9),drive=()=>{const a=src.quaternion;if(was.equals(a))return;was.copy(a);
   if(low){q.copy(a).multiply(zero);H.quaternion.setFromAxisAngle(ax,wrap(about(q,ax))*.5)}      // (hand against forearm, in the forearm's own frame)
   else{q.copy(zero).multiply(a);H.quaternion.setFromAxisAngle(ax,-wrap(about(q,ax)))}};      // (limb against its rest, in the limb's own frame)
  const d=H.updateMatrixWorld,u=H.updateWorldMatrix;H.updateMatrixWorld=function(f){drive();d.call(this,f)};H.updateWorldMatrix=function(a,b){drive();u.call(this,a,b)}}}
