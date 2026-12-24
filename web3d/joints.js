// Joints that only bend the way a person's do. Whatever put him where he is (a recording, a pose, a hand reaching for something, another man in the
// way), the last word is here: an elbow and a knee are hinges, so the upper arm and the thigh turn about their own length until the hinge faces the
// way it is bent; a forearm and a shin have no twist of their own at the hinge, what is left over is the wrist's and the ankle's; and nothing goes
// further than it goes on a man. Hands and feet stay where they were unless that is impossible.
// Ranges, in degrees, from the American Academy of Orthopaedic Surgeons' tables, a little wide because athletes are looser than average.
import * as THREE from 'three';
const V=()=>new THREE.Vector3(),Q=()=>new THREE.Quaternion(),R=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const RANGE={shoulderIn:110,shoulderOut:105,over:45,elbow:152,pronate:92,wrist:82,hipIn:48,hipOut:62,knee:150,footTurn:38,ankle:62};
const A=V(),E=V(),W=V(),u=V(),v=V(),h=V(),n0=V(),f=V(),t=V(),d=V(),qa=Q(),qe=Q(),qw=Q(),qc=Q(),q1=Q(),q2=Q(),q3=Q(),par=Q();
const DOWN=new THREE.Vector3(0,-1,0),FWD=new THREE.Vector3(0,0,1);
const REST=new WeakMap();      // for each man: how far each joint lies from the one above it, before he moved
const rest=a=>{let r=REST.get(a);if(r)return r;r={};const inv=n=>a.T0[n].clone().invert();for(const s of ['Left','Right'])for(const [p,m,e] of [['Arm','ForeArm','Hand'],['UpLeg','Leg','Foot']]){
  // the way each part points at rest, in the man's own frame: from the joint's own offset, which never changes
  const dir=(x,y)=>a.bones[y].position.clone().applyQuaternion(a.T0[x]).normalize();r[s+m]=dir(s+m,s+e);r[s+p]=dir(s+p,s+m);for(const n of [p,m,e])r['i'+s+n]=inv(s+n)}r.iC=inv('Spine2');r.iH=inv('Hips');REST.set(a,r);return r};
const signed=(a,b,ax)=>Math.atan2(t.crossVectors(a,b).dot(ax),a.dot(b));
const setWorld=(b,q)=>{b.parent.getWorldQuaternion(par);b.quaternion.copy(par.invert().multiply(q)).normalize();b.updateMatrixWorld(true)};
// one limb: S the side, arm or leg. Gives back how many degrees it was outside what a man can do
function limb(a,r,S,arm){const B=a.bones,p=S+(arm?'Arm':'UpLeg'),m=S+(arm?'ForeArm':'Leg'),e=S+(arm?'Hand':'Foot'),P=B[p],M=B[m],N=B[e];if(!P||!M||!N)return 0;const o=S==='Left'?1:-1;let out=0;
 A.setFromMatrixPosition(P.matrixWorld);E.setFromMatrixPosition(M.matrixWorld);W.setFromMatrixPosition(N.matrixWorld);u.subVectors(E,A).normalize();v.subVectors(W,E);const l=v.length();v.divideScalar(l);N.getWorldQuaternion(qw);
 let bend=Math.acos(clamp(u.dot(v),-1,1));h.copy(v).addScaledVector(u,-v.dot(u));const mx=(arm?RANGE.elbow:RANGE.knee)*R;
 // which way the hinge would face if the limb had been swung there from hanging straight down, without turning
 B[arm?'Spine2':'Hips'].getWorldQuaternion(qc).multiply(arm?r.iC:r.iH);d.copy(u).applyQuaternion(q1.copy(qc).invert());q2.setFromUnitVectors(DOWN,d);n0.copy(FWD).applyQuaternion(q2).applyQuaternion(qc);n0.addScaledVector(u,-n0.dot(u)).normalize();
 P.getWorldQuaternion(qa);q1.copy(qa).multiply(r['i'+p]);f.copy(FWD).applyQuaternion(q1);f.addScaledVector(u,-f.dot(u));if(f.lengthSq()<1e-6)f.copy(n0);f.normalize();
 // a limb that is all but straight has no plane of its own: it keeps the turn it has
 const has=clamp((bend/R-5)/15,0,1),k=has*has*(3-2*has);if(h.lengthSq()>1e-8)h.normalize();else h.copy(f).multiplyScalar(arm?1:-1);if(!arm)h.negate();
 let now=signed(n0,f,u)*o,want=signed(n0,h,u)*o,dw=want-now;dw=Math.atan2(Math.sin(dw),Math.cos(dw));let tw=now+dw*k;tw=Math.atan2(Math.sin(tw),Math.cos(tw));
 const over=arm?clamp((d.y-.1)/.6,0,1)*RANGE.over:0,hi=((arm?RANGE.shoulderIn:RANGE.hipIn)+over)*R,lo=-((arm?RANGE.shoulderOut:RANGE.hipOut)+over)*R,TL=a._tl||(a._tl={});let ok=tw;
 // past what the shoulder or the hip can turn: to the limit that is nearer, and it stays with that one until the other is clearly nearer (else he would
 // flick from one to the other every frame)
 if(tw>hi||tw<lo){const w=x=>Math.abs(Math.atan2(Math.sin(x),Math.cos(x))),dh=w(tw-hi)-(TL[S+p]===1?.7:0),dl=w(tw-lo)-(TL[S+p]===-1?.7:0),up=dh<dl;TL[S+p]=up?1:-1;ok=up?hi:lo}else TL[S+p]=0;
 let moved=false;if(ok!==tw&&k>.02){out=Math.abs(tw-ok)/R;q3.setFromAxisAngle(u,(ok-tw)*o*k);v.applyQuaternion(q3);moved=true}
 if(bend>mx){t.crossVectors(u,v).normalize();v.applyQuaternion(q3.setFromAxisAngle(t,mx-bend));moved=true;out=Math.max(out,(bend-mx)/R)}
 // the upper part: same direction, turned about its own length
 q3.setFromAxisAngle(u,Math.atan2(Math.sin(ok-now),Math.cos(ok-now))*o);qa.premultiply(q3);setWorld(P,qa);
 // the lower part: carried by the hinge alone
 q1.copy(qa).multiply(r['i'+p]);t.copy(r[m]).applyQuaternion(q1);q2.setFromUnitVectors(t,v);qe.copy(q2).multiply(q1).multiply(a.T0[m]);setWorld(M,qe);
 // the hand or foot keeps looking the way it did, as far as a wrist or an ankle goes: how far it has turned about the forearm, then how far it is bent
 q1.copy(qe).multiply(r['i'+m]);q2.copy(qw).multiply(r['i'+e]);q2.premultiply(q1.clone().invert());if(q2.w<0)q2.set(-q2.x,-q2.y,-q2.z,-q2.w);const ax=r[m];let a2=2*Math.atan2(q2.x*ax.x+q2.y*ax.y+q2.z*ax.z,q2.w);a2=Math.atan2(Math.sin(a2),Math.cos(a2));
 const tl=(arm?RANGE.pronate:RANGE.footTurn)*R,tc=clamp(a2,-tl,tl);q3.setFromAxisAngle(ax,-a2);q3.premultiply(q2);if(q3.w<0)q3.set(-q3.x,-q3.y,-q3.z,-q3.w);const sw=2*Math.acos(clamp(q3.w,-1,1)),sl=(arm?RANGE.wrist:RANGE.ankle)*R;if(sw>sl)q3.slerp(q2.identity(),1-sl/sw);if(sw>sl||tc!==a2)out=Math.max(out,(sw-sl)/R,(Math.abs(a2)-tl)/R);
 q3.multiply(q2.setFromAxisAngle(ax,tc));qw.copy(q1).multiply(q3).multiply(a.T0[e]);setWorld(N,qw);return out}
export function joints(a){if(!a.bones||!a.T0||!a.bones.Spine2)return 0;const r=rest(a);let m=0;for(const S of ['Left','Right']){m=Math.max(m,limb(a,r,S,true),limb(a,r,S,false))}a._bad=m;a._turned=false;return m}
// for the tests: how far each hinge is out of its plane, or bent the wrong way, in degrees
const x1=V(),x2=V(),x3=V();
export function hinge(a){const r=rest(a),o={};for(const S of ['Left','Right'])for(const [p,m,e,s] of [['Arm','ForeArm','Hand',1],['UpLeg','Leg','Foot',-1]]){const B=a.bones;x1.setFromMatrixPosition(B[S+p].matrixWorld);x2.setFromMatrixPosition(B[S+m].matrixWorld);x3.setFromMatrixPosition(B[S+e].matrixWorld);x3.sub(x2).normalize();x2.sub(x1).normalize();const b=Math.acos(clamp(x2.dot(x3),-1,1))/R;x3.addScaledVector(x2,-x3.dot(x2)).normalize();
  x1.set(0,0,s).applyQuaternion(B[S+p].getWorldQuaternion(q1).multiply(r['i'+S+p]));x1.addScaledVector(x2,-x1.dot(x2)).normalize();o[S+m]=b<12?0:Math.acos(clamp(x1.dot(x3),-1,1))/R}return o}
