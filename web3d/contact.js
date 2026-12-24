// Nobody passes through anybody. After every player has been posed, his arms and legs are kept out of his own body and out of each
// other, and then the players are kept out of one another: chests push apart, arms and legs slide round what they meet, and a man who
// lands on another comes to rest on top of him. The sizes were measured off the models themselves (padded, in uniform).
import * as THREE from 'three';
import {joints as human} from './joints.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),V=()=>new THREE.Vector3();
// half the width of the body, how far it goes in front of the spine and behind it (the hips, then the chest), the head, the arms and the legs
const SIZE={football:{h:[.182,.150,.118],c:[.205,.166,.146],hd:.158,hy:.10,ar:.050,fa:.040,th:.105,sh:.062},hockey:{h:[.205,.168,.150],c:[.212,.174,.152],hd:.140,hy:.10,ar:.058,fa:.052,th:.120,sh:.075},baseball:{h:[.178,.145,.106],c:[.200,.142,.118],hd:.120,hy:.10,ar:.045,fa:.038,th:.100,sh:.058},basketball:{h:[.180,.138,.112],c:[.196,.130,.114],hd:.100,hy:.09,ar:.040,fa:.034,th:.098,sh:.056},boxing:{h:[.178,.138,.112],c:[.196,.128,.114],hd:.100,hy:.09,ar:.044,fa:.042,th:.104,sh:.058,gl:.072}};
SIZE.goalie=SIZE.hockey;SIZE.pitcher=SIZE.baseball;SIZE.soccer=SIZE.keeper=SIZE.basketball;SIZE.football_far=SIZE.football;
const JN=['Hips','Spine1','Neck','Head','LeftArm','LeftForeArm','LeftHand','LeftHandMiddle1','RightArm','RightForeArm','RightHand','RightHandMiddle1','LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase','RightUpLeg','RightLeg','RightFoot','RightToeBase'];
const _p=V(),_d=V(),_u=V(),_c=V(),_o=V(),_n=V(),_q=new THREE.Quaternion(),_q2=new THREE.Quaternion(),_q3=new THREE.Quaternion(),_f=V(),_t=V();
export function bodyOf(ath,sport,b={}){if(ath.own&&ath.own.size){ath.body={...ath.own.size,k:b.tall||1};return ath}      // (a man on his own body was measured in what he wears: research/player_glb.py)
 const s=SIZE[sport]||SIZE.basketball,w=b.weight||0,m=((b.muscle??.5)-.5)*.06;const f=(q,k)=>[q[0]*(1+w*.20+m),q[1]*(1+w*k+m),q[2]*(1+w*.12+m)];ath.body={...s,h:f(s.h,.42),c:f(s.c,.18),k:b.tall||1};return ath}
// where everything is now
function read(a){const J=a._J||(a._J={p:{},R:[V(),V(),V()],H:[V(),V(),V()]});for(const n of JN){const b=a.bones[n];if(b)(J.p[n]||(J.p[n]=V())).setFromMatrixPosition(b.matrixWorld)}
 for(const [n,X] of [['Spine1',J.R],['Hips',J.H]]){a.bones[n].matrixWorld.decompose(_p,_q,_d);_q.multiply(_q2.copy(a.T0[n]).invert());X[0].set(1,0,0).applyQuaternion(_q);X[1].set(0,1,0).applyQuaternion(_q);X[2].set(0,0,1).applyQuaternion(_q)}
 J.top=(J.top||V()).lerpVectors(J.p.Spine1,J.p.Neck,.72);J.hc=(J.hc||V()).copy(J.p.Head).addScaledVector(_t.subVectors(J.p.Head,J.p.Neck).normalize(),a.body.hy*a.body.k);J.low=(J.low||V()).copy(J.p.Hips).addScaledVector(J.H[1],-.05);return J}
// how far he comes out in front at this height (his own body was measured at five)
const rise=(F,t)=>{const x=t*4,i=Math.min(3,Math.floor(x));return F[i]+(F[i+1]-F[i])*(x-i)};
// a point (with a thickness r) pushed out of a body's hips, chest or head. Gives back how far it had to go
function outOf(a,p,r,o){const J=a._J,S=a.body,k=S.k;let dep=0;o.copy(p);const m=J.p.Spine1,dx=p.x-m.x,dy=p.y-m.y,dz=p.z-m.z,far=(1.05+r)*k;if(dx*dx+dy*dy+dz*dz>far*far)return 0;   // (nothing of his trunk or head is further from his spine than this)
 for(let i=0;i<2;i++){const A=i?J.p.Spine1:J.low,B=i?J.top:J.p.Spine1,X=i?J.R:J.H,q=i?S.c:S.h;_u.subVectors(B,A);const L=_u.length();_u.divideScalar(L);const t=_d.subVectors(o,A).dot(_u),tc=clamp(t,0,L);_c.copy(A).addScaledVector(_u,tc);_d.subVectors(o,_c);const x=_d.dot(X[0]),z=_d.dot(X[2]),y=t-tc,a_=q[0]*k+r,F=i?S.cf:S.hf,b_=(z>0?F?rise(F,tc/L):q[1]:q[2])*k+r,s=Math.cbrt(Math.abs(x/a_)**3+Math.abs(z/b_)**3+Math.abs(y/(r+.05))**3);/* a rounded box, as a chest is, not an egg */
  if(s<1){if(s<.05){_o.copy(_c).addScaledVector(X[2],b_)}else _o.copy(_c).addScaledVector(X[0],x/s).addScaledVector(X[2],z/s).addScaledVector(_u,y/s);dep=Math.max(dep,_o.distanceTo(o));o.copy(_o)}}
 _d.subVectors(o,J.hc);const h=S.hd*k+r,l=_d.length();if(l<h){if(l<.01)_d.copy(J.R[2]);else _d.divideScalar(l);dep=Math.max(dep,h-l);o.copy(J.hc).addScaledVector(_d,h)}return dep}
// nearest points of two segments
const s1=V(),s2=V(),s3=V(),near1=V(),near2=V();
export function nearest(p1,q1,p2,q2){s1.subVectors(q1,p1);s2.subVectors(q2,p2);s3.subVectors(p1,p2);const a=s1.dot(s1),e=s2.dot(s2),f=s2.dot(s3),c=s1.dot(s3),b=s1.dot(s2),dn=a*e-b*b;let s=dn>1e-9?clamp((b*f-c*e)/dn,0,1):0,t=(b*s+f)/e;if(t<0){t=0;s=clamp(-c/a,0,1)}else if(t>1){t=1;s=clamp((b-c)/a,0,1)}near1.copy(p1).addScaledVector(s1,s);near2.copy(p2).addScaledVector(s2,t);return near1.distanceTo(near2)}
// turn a bone about its joint so that what is at from goes toward to
function swing(a,bone,from,to){const b=a.bones[bone],P=a._J.p[bone];_f.subVectors(from,P);_t.subVectors(to,P);if(_f.lengthSq()<1e-5||_t.lengthSq()<1e-5)return;_q3.setFromUnitVectors(_f.normalize(),_t.normalize());b.getWorldQuaternion(_q);_q.premultiply(_q3);b.parent.getWorldQuaternion(_q2);b.quaternion.copy(_q2.invert().multiply(_q));b.updateMatrixWorld(true);
 const sd=bone.startsWith('Left')?'Left':'Right';for(const n of /Leg/.test(bone)?['UpLeg','Leg','Foot','ToeBase']:['Arm','ForeArm','Hand','HandMiddle1'])a._J.p[sd+n].setFromMatrixPosition(a.bones[sd+n].matrixWorld);a._hit=a._turned=true;a._v=(a._v||0)+1}
const ease_=x=>x*x*(3-2*x),k1=V(),k2=V(),k3=V(),k4=V();
// two-bone arm: the wrist to a point in the world, w of the way there, the elbow out the way it should point
export function ik(a,sd,to,pole=null,w=1){const J=a._J.p,A=J[sd+'Arm'],E=J[sd+'ForeArm'],W=J[sd+'Hand'],la=A.distanceTo(E),lb=E.distanceTo(W);k1.lerpVectors(W,to,w).sub(A);const d=clamp(k1.length(),Math.abs(la-lb)+.02,la+lb-.004);k1.normalize();const R=a._J.R,o=sd==='Left'?1:-1;k2.copy(R[0]).multiplyScalar(o*(pole?pole[0]:.6)).addScaledVector(R[1],pole?pole[1]:-1).addScaledVector(R[2],pole?pole[2]:-.1);k2.addScaledVector(k1,-k2.dot(k1)).normalize();const ca=(la*la+d*d-lb*lb)/(2*la*d),sa=Math.sqrt(Math.max(0,1-ca*ca));k3.copy(A).addScaledVector(k1,la*ca).addScaledVector(k2,la*sa);k4.copy(A).addScaledVector(k1,d);if(w<1)k3.lerp(E,(1-w)*.5);swing(a,sd+'Arm',E,k3);swing(a,sd+'ForeArm',W,k4)}
// a hand taken to a point in the world, from where the body is this moment (a hand on a stick, a glove on a chin)
export function handTo(a,sd,to,pole=null,w=1){a.obj.updateMatrixWorld(true);read(a);ik(a,sd,to,pole,w);const J=a._J.p;h1.subVectors(J[sd+'HandMiddle1'],J[sd+'Hand']).multiplyScalar(-.85).add(to);ik(a,sd,h1,pole,w)}
const h1=V();
const e1=V(),e2=V(),e3=V(),e4=V();
const HND=[.4,.72,1,1.35,1.75],GLV=[.4,.72,1,1.45];
// a foot set down at a place on the floor (its ankle at to), the knee out the way it should point; yaw: where the toes look, up: how far the heel is off the floor
export const legTo=(a,sd,to,pole)=>{const J=a._J.p,A=J[sd+'UpLeg'],E=J[sd+'Leg'],W=J[sd+'Foot'],la=A.distanceTo(E),lb=E.distanceTo(W);k1.subVectors(to,A);const d=clamp(k1.length(),Math.abs(la-lb)+.02,la+lb-.003);k1.normalize();k2.copy(pole).addScaledVector(k1,-pole.dot(k1)).normalize();const ca=(la*la+d*d-lb*lb)/(2*la*d),sa=Math.sqrt(Math.max(0,1-ca*ca));k3.copy(A).addScaledVector(k1,la*ca).addScaledVector(k2,la*sa);k4.copy(A).addScaledVector(k1,d);swing(a,sd+'UpLeg',E,k3);swing(a,sd+'Leg',W,k4)};
export function footTo(a,sd,to,pole,yaw,up=0){legTo(a,sd,to,pole);const J=a._J.p;
 const F=a.bones[sd+'Foot'];_q.setFromAxisAngle(_t.set(0,1,0),yaw).multiply(_q2.setFromAxisAngle(_t.set(1,0,0),up)).multiply(a.T0[sd+'Foot']);F.parent.getWorldQuaternion(_q2);F.quaternion.copy(_q2.invert().multiply(_q));F.updateMatrixWorld(true);J[sd+'ToeBase'].setFromMatrixPosition(a.bones[sd+'ToeBase'].matrixWorld)}
// a skater leaning into a turn: the inside knee bends and the outside leg reaches, so both blades are as high off the ice as they were
// before he leaned, and the boots keep their tilt, on their edges
export function edges(a){a.obj.updateMatrixWorld(true);const J=read(a).p,k=a.obj.scale.y;e4.set(0,.05,1).applyQuaternion(a.obj.quaternion);for(const sd of ['Left','Right']){const F=a.bones[sd+'Foot'],W=J[sd+'Foot'];e2.copy(W);e2.y=a.obj.position.y+a.obj.worldToLocal(e3.copy(W)).y*k;F.getWorldQuaternion(eq);legTo(a,sd,e2,e4);F.parent.getWorldQuaternion(_q2);F.quaternion.copy(_q2.invert().multiply(eq));F.updateMatrixWorld(true);J[sd+'ToeBase'].setFromMatrixPosition(a.bones[sd+'ToeBase'].matrixWorld)}}
const eq=new THREE.Quaternion();
export const readNow=a=>{a.obj.updateMatrixWorld(true);return read(a)};
// one arm, kept out of one body (his own or somebody else's): the elbow first, then the forearm and the hand
function armOut(a,sd,o,own){const J=a._J.p,S=a.body,k=S.k,A=J[sd+'Arm'],E=J[sd+'ForeArm'],W=J[sd+'Hand'],H=J[sd+'HandMiddle1'];let mx=0;
 let d=outOf(o,E,S.ar*k*(own?.75:1),e1);if(d>.004){swing(a,sd+'Arm',E,e1);mx=d}
 if(!own){e3.lerpVectors(A,E,.6);d=outOf(o,e3,S.ar*k,e1);if(d>.004){swing(a,sd+'Arm',e3,e1);mx=Math.max(mx,d)}}
 let best=0;for(const u of S.gl?GLV:HND){if(u<=1)e3.lerpVectors(E,W,u);else e3.copy(W).addScaledVector(e4.subVectors(H,W),(u-1)/.35*1);d=outOf(o,e3,(u>1?S.gl||.030:S.fa)*k,e1);if(d>best){best=d;e2.copy(e1);_n.copy(e3)}}
 if(best>.004){swing(a,sd+'ForeArm',_n,e2);mx=Math.max(mx,best)}return mx}
// and the open hand laid along what it touches: bent back at the wrist until neither the knuckles nor the fingertips are in him, the whole arm coming
// away by what the wrist cannot give
function handOut(a,sd,o){if(a.body.gl)return;const J=a._J.p,k=a.body.k,H=J[sd+'Hand'],M=J[sd+'HandMiddle1'];if(H.distanceToSquared(o._J.p.Spine1)>.7)return;for(let q=0;q<2;q++){e3.copy(H).addScaledVector(e4.subVectors(M,H),2.05);let d=outOf(o,e3,.034*k,e1);if(d>.006)swing(a,sd+'Hand',e3,e1);e3.copy(M);d=outOf(o,e3,.040*k,e1);if(d>.006)swing(a,sd+'ForeArm',e3,e1);else break}
 // a straight arm cannot be swung out of him: the elbow bends more, on the side it already is, and the hand comes back by as much as it was in
 for(let q=0;q<2;q++){e3.copy(M);const d=outOf(o,e3,.036*k,e1);if(d<.010)break;const A=J[sd+'Arm'],E=J[sd+'ForeArm'],R=a._J.R,s=sd==='Left'?1:-1;h2.copy(H).add(e1).sub(e3);h1.subVectors(H,A).normalize();e4.subVectors(E,A);e4.addScaledVector(h1,-e4.dot(h1));if(e4.lengthSq()<1e-5)e4.copy(R[1]).multiplyScalar(-1).addScaledVector(R[0],.6*s);e4.normalize();ik(a,sd,h2,[e4.dot(R[0])*s,e4.dot(R[1]),e4.dot(R[2])],1)}
 // curled fingers open flat on him, and the thumb, which hangs under the palm, opens out of him
 for(const f of ['HandMiddle3','HandPinky3']){const b=a.bones[sd+f];if(!b)continue;h2.setFromMatrixPosition(b.matrixWorld);if(outOf(o,h2,.012*k,e1)>.004){if(a.open)a.open(sd[0],1);h1.setFromMatrixPosition(a.bones[sd+'Hand'].matrixWorld);h2.setFromMatrixPosition(b.matrixWorld);if(outOf(o,h2,.014*k,e1)>.004)swing(a,sd+'Hand',h2,e1)}}
 const T=a.bones[sd+'HandThumb1'],T3=a.bones[sd+'HandThumb3'];if(!T||!T3)return;for(let q=0;q<2;q++){h1.setFromMatrixPosition(T.matrixWorld);h2.setFromMatrixPosition(T3.matrixWorld);h2.addScaledVector(e4.subVectors(h2,h1),.35);const d=outOf(o,h2,.012*k,e1);if(d<.004)return;e3.subVectors(h2,h1).normalize();e4.subVectors(e1,h1).normalize();_q.setFromUnitVectors(e3,e4);T.getWorldQuaternion(_q2);_q.multiply(_q2);T.parent.getWorldQuaternion(_q3);T.quaternion.copy(_q3.invert().multiply(_q));T.updateMatrixWorld(true)}}
// one leg, kept out of a body
function legOut(a,sd,o){const J=a._J.p,S=a.body,k=S.k,K=J[sd+'Leg'],F=J[sd+'Foot'],T=J[sd+'ToeBase'];let mx=0,d=outOf(o,K,S.sh*k,e1);if(d>.004){swing(a,sd+'UpLeg',K,e1);mx=d}let best=0;for(const u of [.35,.7,1,1.3]){if(u<=1)e3.lerpVectors(K,F,u);else e3.copy(T);d=outOf(o,e3,S.sh*k*.9,e1);if(d>best){best=d;e2.copy(e1);_n.copy(e3)}}if(best>.004){swing(a,sd+'Leg',_n,e2);mx=Math.max(mx,best)}return mx}
// two limbs that cross: each gives way by half (or one of them by all of it)
const c1=V(),c2=V(),dir=V();
function part(a,ba,A0,A1,b,bb,B0,B1,min,wa=.5,side=null){const l=nearest(A0,A1,B0,B1);if(l>=min)return 0;c1.copy(near1);c2.copy(near2);dir.subVectors(c1,c2);if(l<.012){if(side)dir.copy(side);else dir.crossVectors(s1,s2)}if(dir.lengthSq()<1e-9)dir.set(0,1,0);dir.normalize();const g=min-l;
 if(wa>0)swing(a,ba,c1,e1.copy(c1).addScaledVector(dir,g*wa));if(wa<1)swing(b,bb,c2,e1.copy(c2).addScaledVector(dir,-g*(1-wa)));return g}
// a man and his own limbs
export function selfContact(a){a._hit=false;if(!a.body||a.noContact||window.__noContact)return 0;const J=read(a),p=J.p,S=a.body,k=S.k;let mx=0;
 for(let q=0;q<2;q++){let m=0;for(const sd of ['Left','Right'])m=Math.max(m,armOut(a,sd,a,true));
  // his forearms, unless he is holding something with both hands; then each hand and forearm against his thighs
  if(!a.twoHands){m=Math.max(m,part(a,'LeftForeArm',p.LeftForeArm,p.LeftHand,a,'RightForeArm',p.RightForeArm,p.RightHand,(S.fa*2-.004)*k,.5,J.R[2]));if(S.gl)m=Math.max(m,part(a,'LeftForeArm',p.LeftHand,p.LeftHandMiddle1,a,'RightForeArm',p.RightHand,p.RightHandMiddle1,(S.gl*2-.012)*k,.5,J.R[0]))}
  for(const sd of ['Left','Right'])for(const l of ['Left','Right']){m=Math.max(m,part(a,sd+'ForeArm',p[sd+'ForeArm'],p[sd+'HandMiddle1'],a,l+'UpLeg',c0(p[l+'UpLeg'],p[l+'Leg'],l),p[l+'Leg'],(S.th*.82+.028)*k,1))}
  // his knees, shins and feet pass each other, they do not cross through
  m=Math.max(m,part(a,'LeftUpLeg',p.LeftLeg,p.LeftFoot,a,'RightUpLeg',p.RightLeg,p.RightFoot,S.sh*1.75*k,.5,J.H[0]));m=Math.max(m,part(a,'LeftUpLeg',p.LeftFoot,p.LeftToeBase,a,'RightUpLeg',p.RightFoot,p.RightToeBase,.088*k,.5,J.H[0]));mx=Math.max(mx,m);if(m<.006)break}return mx}
const c0_={Left:V(),Right:V()};function c0(A,B,l){return c0_[l].lerpVectors(A,B,.42)}   // the thigh from below the hip joint
// every limb of one man against every limb of the other. A limb: the joint that turns, from, to, how thick, how much it gives way (hands and forearms
// go round shoulders, thighs and shins; two alike share it)
const LB=[['ForeArm','ForeArm','Hand','fa',3],['ForeArm','Hand','HandMiddle1','hn',4],['Arm','Arm','ForeArm','ar',1],['','Arm','ForeArm','sp',0],['UpLeg','UpLeg','Leg','th',.5],['Leg','Leg','Foot','sh',1.5],['Leg','Foot','ToeBase','ft',2]];
const LA=[],LC=[];for(let i=0;i<14;i++){LA.push({A:V(),B:V(),m:V()});LC.push({A:V(),B:V(),m:V()})}
const lay=(a,L)=>{const p=a._J.p,k=a.body.k;for(let q=0;q<14;q++){const sd=q<7?'Left':'Right',d=LB[q%7],o=L[q],A=p[sd+d[1]],B=p[sd+d[2]];o.A.copy(A);o.B.copy(B);if(d[3]==='sp')o.B.lerpVectors(A,B,.22);else if(d[3]==='th')o.A.lerpVectors(A,B,.38);else if(d[3]==='hn'&&!a.body.gl)o.B.addScaledVector(_t.subVectors(B,A),.75);else if(d[3]==='ar')o.A.lerpVectors(A,B,.25);
  o.r=(d[3]==='hn'&&a.body.gl?a.body.gl-.012:a.body[d[3]]??{sp:a.body.ar*1.5,hn:.030,ft:.046}[d[3]])*k;o.b=d[0]?sd+d[0]:'';o.up=d[3]==='fa'?sd+'Arm':d[3]==='sh'?sd+'UpLeg':'';o.w=d[4]*(d[3]==='fa'||d[3]==='hn'?a.hold&&a.hold.includes(sd[0])?.001:1:1);o.m.lerpVectors(o.A,o.B,.5);o.h=o.A.distanceTo(o.B)/2+o.r}};
function limbs(a,b){let any=0;lay(a,LA);lay(b,LC);for(let i=0;i<14;i++)for(let j=0;j<14;j++){let x=LA[i],y=LC[j];if(!x.b&&!y.b||x.w+y.w<=1.5)continue;const R=x.h+y.h;if(x.m.distanceToSquared(y.m)>R*R)continue;const l=nearest(x.A,x.B,y.A,y.B),min=x.r+y.r-.004;if(l>=min-.003)continue;
  c1.copy(near1);c2.copy(near2);dir.subVectors(c1,c2);if(l<.012)dir.subVectors(a._J.p.Spine1,b._J.p.Spine1).setY(0);if(dir.lengthSq()<1e-9)dir.set(0,1,0);dir.normalize();const g=Math.min(min-l,.09),wa=x.b?y.b?Math.abs(x.w-y.w)<.6?.5:x.w>y.w?1:0:1:0;any=Math.max(any,min-l);
  // close to the elbow or the knee the whole limb moves, further out it turns at the hinge
  if(wa>0){const root=x.up&&c1.distanceTo(x.A)<x.h*.55;swing(a,root?x.up:x.b,c1,e1.copy(c1).addScaledVector(dir,g*wa))}if(wa<1){const root=y.up&&c2.distanceTo(y.A)<y.h*.55;swing(b,root?y.up:y.b,c2,e1.copy(c2).addScaledVector(dir,-g*(1-wa)))}
  if(wa>0)lay(a,LA);if(wa<1)lay(b,LC)}return any}
// a palm laid flat on somebody: the fingers up and a little out, the wrist off him, the elbow behind it
const mA=new THREE.Matrix4(),mB=new THREE.Matrix4(),pf=V(),pn=V(),px_=V();
function palm(a,sd,at,n,up,pole,w){pf.copy(up).addScaledVector(n,-up.dot(n)).normalize();h2.copy(at).addScaledVector(n,.040).addScaledVector(pf,-.075);ik(a,sd,h2,pole,w);const B=a.bones[sd+'Hand'],s=sd==='Left'?1:-1;pf.addScaledVector(n,.12).normalize();pn.copy(n).negate().addScaledVector(pf,n.dot(pf)).normalize();px_.crossVectors(pf,pn);mA.makeBasis(pf,pn,px_);pf.set(s,0,0);pn.set(0,-1,0);px_.crossVectors(pf,pn);mB.makeBasis(pf,pn,px_);_q.setFromRotationMatrix(mA.multiply(mB.transpose())).multiply(a.T0[sd+'Hand']);
 B.getWorldQuaternion(_q2);_q2.slerp(_q,w);B.parent.getWorldQuaternion(_q3);B.quaternion.copy(_q3.invert().multiply(_q2));B.updateMatrixWorld(true);a._J.p[sd+'HandMiddle1'].setFromMatrixPosition(a.bones[sd+'HandMiddle1'].matrixWorld);a._hit=a._turned=true}
const h2=V();
// how thick a body is in a direction
const thick=(a,X,q,n)=>{const x=n.dot(X[0]),z=n.dot(X[2]);return Math.sqrt((q[0]*x)**2+((z>0?q[1]:q[2])*z)**2)*a.body.k};
const LT=(a)=>a.down?1:0;
/* everybody on the field, after they have all been posed. a.fix: he stays where he is; a.down: he is on the ground or going there;
   a.hold: 'L','R','LR', a hand that has the ball (others give way to it); a.grab: the man he has hold of (his arms may touch him) */
let PAIRS=[];
export const empty=()=>{PAIRS=[];for(const x of [...LA,...LC])for(const k in x)if(x[k]&&typeof x[k]==='object'&&!x[k].isVector3)x[k]=null};      // a game is over: nobody is kept
const apart_=(a,b,g)=>{dir.y=0;let h=dir.length();if(h<.01){dir.subVectors(a.obj.position,b.obj.position).setY(0);h=dir.length()||1}dir.divideScalar(h);const wa=a.fix?0:b.fix?1:.5;g=Math.min(g,.14);move(a,dir,g*wa);move(b,dir,-g*(1-wa))},sh1=V(),sh2=V(),SD=['Left','Right'];
function shoulders(a,b){for(const [x,y] of [[a,b],[b,a]])for(const sd of SD){let best=0;const J=x._J.p,r=x.body.ar*x.body.k;for(const u of [.12,.5]){e3.lerpVectors(J[sd+'Arm'],J[sd+'ForeArm'],u);const d=outOf(y,e3,u<.3?Math.min(r*1.35,.11):r,e1);if(d>best){best=d;dir.subVectors(e1,e3)}}if(best>.012)apart_(x,y,best*.85)}
 for(const s of SD)for(const t of SD){const A=a._J.p,B=b._J.p;let R=(a.body.ar*a.body.k+b.body.ar*b.body.k)*1.12;sh1.lerpVectors(A[s+'Arm'],A[s+'ForeArm'],.55);sh2.lerpVectors(B[t+'Arm'],B[t+'ForeArm'],.55);let l=nearest(A[s+'Arm'],sh1,B[t+'Arm'],sh2);if(l<R-.01){dir.subVectors(near1,near2);apart_(a,b,(R-l)*.8)}
  R=(a.body.th*a.body.k+b.body.th*b.body.k)*.92;l=nearest(A[s+'UpLeg'],A[s+'Leg'],B[t+'UpLeg'],B[t+'Leg']);if(l<R-.01){dir.subVectors(near1,near2);apart_(a,b,(R-l)*.6)}}}
export function contacts(list,dt=1/60){PAIRS=[];const L=list.filter(a=>a.body&&!a.noContact&&a.obj.visible&&a.obj.parent);if(L.length<2){return 0}
 let close=0;const P=[];for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j];const x=a.obj.position.x-b.obj.position.x,z=a.obj.position.z-b.obj.position.z;if(x*x+z*z<(a.down||b.down||a.rag||b.rag?5.3:3.2))P.push([a,b])}
 for(const a of L){a._near=false;a._v=0}for(const [a,b] of P)a._near=b._near=true;for(const a of L)if(a._near){a.obj.updateMatrixWorld(true);read(a);a._hit=false;a._up=0}else if(a.hoist){a.hoist=0}
 PAIRS=P;if(!P.length)return 0;let mx=0;
 // chests and hips, twice over so that a pile sorts itself out
 for(let q=0;q<3;q++)for(const [a,b] of P){const A=a._J,B=b._J;for(const [a0,a1,Xa,qa] of [[A.low,A.p.Spine1,A.H,a.body.h],[A.p.Spine1,A.top,A.R,a.body.c]])for(const [b0,b1,Xb,qb] of [[B.low,B.p.Spine1,B.H,b.body.h],[B.p.Spine1,B.top,B.R,b.body.c]]){
   const l=nearest(a0,a1,b0,b1);if(l>.7)continue;dir.subVectors(near1,near2);const flat=a.down&&b.down;if(!flat)dir.y=0;if(dir.lengthSq()<1e-4){dir.subVectors(a.obj.position,b.obj.position);if(flat)dir.set(0,1,0);else dir.y=0;if(dir.lengthSq()<1e-6)dir.set(1,0,0)}dir.normalize();
   if(flat&&Math.abs(dir.y)<.35&&l<.16)dir.set(dir.x*.5,(a.obj.position.y+(a.hoist||0)+A.p.Spine1.y>=b.obj.position.y+(b.hoist||0)+B.p.Spine1.y?1:-1),dir.z*.5).normalize();
   const gap=thick(a,Xa,qa,_n.copy(dir).negate())+thick(b,Xb,qb,dir)*1;const real=flat?l:Math.hypot(near1.x-near2.x,near1.z-near2.z)>1e-4||Math.abs(near1.y-near2.y)<.3?Math.hypot(near1.x-near2.x,(near1.y-near2.y)*.6,near1.z-near2.z):l;
   if(real<gap-.002){const g=gap-real;mx=Math.max(mx,g);if(a.rag&&b.rag)continue;const wa=a.fix||a.rag?0:b.fix||b.rag?1:a.down&&!b.down?.2:b.down&&!a.down?.8:.5;
    if(flat&&Math.abs(dir.y)>.3){const top=dir.y>0?a:b;const u=g*Math.abs(dir.y);top._up+=u;for(const n in top._J.p)top._J.p[n].y+=u;for(const v of [top._J.top,top._J.hc,top._J.low])v.y+=u;const h=g*Math.hypot(dir.x,dir.z);if(h>.002){move(a,dir,h*wa);move(b,dir,-h*(1-wa))}}
    else{move(a,dir,g*wa);move(b,dir,-g*(1-wa))}}}
  // heads: a helmet does not go into a helmet
  const hl=A.hc.distanceTo(B.hc),hm=a.body.hd*a.body.k+b.body.hd*b.body.k;if(hl<hm){dir.subVectors(A.hc,B.hc);if(!(a.down&&b.down))dir.y=0;if(dir.lengthSq()<1e-5)dir.set(1,0,0);dir.normalize();const g=a.rag&&b.rag?0:a.down&&b.down?hm-hl:Math.max(0,Math.sqrt(Math.max(0,hm*hm-(A.hc.y-B.hc.y)**2))-Math.hypot(A.hc.x-B.hc.x,A.hc.z-B.hc.z));mx=Math.max(mx,g);const wa=a.fix||a.rag?0:b.fix||b.rag?1:.5;move(a,dir,g*wa);move(b,dir,-g*(1-wa))}
  // and a head does not go into a chest or a back
  if(!(a.down||b.down||a.rag||b.rag))for(const [x,y] of [[a,b],[b,a]]){const d=outOf(y,x._J.hc,x.body.hd*x.body.k*.88,e1);if(d<.004)continue;dir.subVectors(e1,x._J.hc);dir.y=0;let h=dir.length();if(h<.01){dir.subVectors(x.obj.position,y.obj.position).setY(0);h=dir.length()||1}dir.divideScalar(h);const g=Math.min(d,.2),wa=x.fix?0:y.fix?1:.5;mx=Math.max(mx,g);move(x,dir,g*wa);move(y,dir,-g*(1-wa))}
  // shoulders: the round of a shoulder (and the pad on it) goes neither into the other man's chest nor into his shoulder, and thighs do not share a
  // place. The men stand that much further apart
  if(!(a.down||b.down||a.rag||b.rag)&&(q||A.p.Spine1.distanceToSquared(B.p.Spine1)<1.2))shoulders(a,b)}
 for(const a of L)if(a._near){const want=a._up,h=a.hoist||0;a.hoist=h+(want-h)*(want>h?1-Math.exp(-dt*26):1-Math.exp(-dt*8));if(a.hoist>.002)a.model.position.y+=a.hoist/(a.body.k||1);else a.hoist=0;if(a._mv||a.hoist){a._mv=false;a.obj.updateMatrixWorld(true);read(a)}}
 // hands that go somewhere: a.reach={L:{on:him, x, y, hip, pole}, R:...} puts a palm flat on the near side of the other man
 for(const a of L)if(a._near&&a.reach){a._rw=Math.min(1,(a._rw||0)+dt*7);for(const q of ['L','R']){const T=a.reach[q];if(!T||!T.on._J||!T.on._near)continue;const o=T.on._J,sd=q==='L'?'Left':'Right',X=T.hip?o.H:o.R,b=T.hip?o.low:o.p.Spine1;dir.subVectors(a._J.p.Spine1,o.p.Spine1);dir.y=0;if(dir.lengthSq()<1e-6)continue;dir.normalize();
   // x is toward HIS left as the man who reaches sees it
   c1.set(dir.z,0,-dir.x).multiplyScalar(-T.x).add(b).addScaledVector(X[1],T.y);c1.addScaledVector(dir,T.back?-.05:.05);outOf(T.on,c1,.024,c2);palm(a,sd,c2,dir,X[1],T.pole,ease_(a._rw))}}else if(a._rw)a._rw=0;
 // then arms and legs
 for(let q=0;q<7;q++){let any=0;for(const p2 of P){const [a,b]=p2;if(p2[2]===a._v&&p2[3]===b._v)continue;/* nothing about these two has changed since they were last found clear */p2[2]=a._v;p2[3]=b._v;for(const [x,y] of [[a,b],[b,a]]){
  for(const sd of ['Left','Right']){if(!(x.hold&&x.hold.includes(sd[0])))any=Math.max(any,armOut(x,sd,y,false));any=Math.max(any,legOut(x,sd,y))}
  if(x===a)any=Math.max(any,limbs(a,b))}}
  for(const a of L)if(a._near&&a._hit)for(const sd of ['Left','Right'])armOut(a,sd,a,true);mx=Math.max(mx,any);if(any<.006)break}
 // an arm that is still caught between two bodies: the men give each other that much more room
 for(let q=0;q<2;q++){let any=0;for(const [a,b] of P){if(a.down||b.down||a.rag||b.rag)continue;const g=Math.min(.08,Math.max(armIn(a,b),armIn(b,a)));if(g<.008)continue;any=1;dir.subVectors(a._J.p.Spine1,b._J.p.Spine1).setY(0);if(dir.lengthSq()<1e-6)dir.set(1,0,0);dir.normalize();const wa=a.fix?0:b.fix?1:.5;move(a,dir,g*wa);move(b,dir,-g*(1-wa));a._mv=b._mv=false;a.obj.updateMatrixWorld(true);b.obj.updateMatrixWorld(true);a._hit=b._hit=true}if(!any)break}
 // the joints have the word before the last: what a wrist or an elbow would not do is taken back, and then hands and feet come out of the bodies once more
 for(let q=0;q<2;q++){for(const a of L)if(a._near&&a._turned)human(a),read(a);for(const [a,b] of P)for(const [x,y] of [[a,b],[b,a]])for(const sd of ['Left','Right']){armOut(x,sd,y,false);legOut(x,sd,y);handOut(x,sd,y)}}
 for(const a of L)if(a._hit&&a.afterContact){if(a._turned)human(a);a.afterContact()}return mx}
// whoever had an arm or a leg put somewhere since his joints were last looked at (a glove on a chin, a hand on a stick)
export const settle=list=>{for(const a of list)if(a._turned&&a.obj.visible){a.obj.updateMatrixWorld(true);human(a);if(a.afterContact)a.afterContact()}};
// nobody's arm or leg is in one place now and somewhere else a sixtieth of a second later: each joint turns no faster than a man can turn it. Measured
// on athletes: a sprinter's knee and hip about 1,000 degrees a second, an elbow in a jab or a pass 1,500 to 2,500 (a recorded throw or punch is let be)
const FAST={Arm:900,ForeArm:1300,UpLeg:800,Leg:1200},_c0=new THREE.Quaternion();
export function calm(list,dt){if(dt<=0)return;for(const a of list){if(!a.bones||!a.obj.visible)continue;const V=a.mv,free=a.rag||a.fall||a._n<3||V&&!V.loop&&V.w>.5||a._cp&&a._cp.distanceToSquared(a.obj.position)>.6;(a._cp||(a._cp=V_())).copy(a.obj.position);const L=a._calm||(a._calm={});let hit=false;
 for(const sd of ['Left','Right'])for(const n in FAST){const b=a.bones[sd+n],k=sd+n;if(!b)continue;let q=L[k];if(!q){L[k]=b.quaternion.clone();continue}if(!free&&a._near&&/Arm/.test(n)){_c0.copy(q).slerp(b.quaternion,1-Math.exp(-dt*(V&&V.w>.5?45:24)));b.quaternion.copy(_c0);hit=true}      // (two men's hands fighting for the same place settle, they do not flicker)
  if(!free){const w=2*Math.acos(Math.min(1,Math.abs(q.dot(b.quaternion)))),mx=FAST[n]*(V&&V.w>.5?1.25:1)*.01745*Math.min(dt,.05);if(w>mx){_c0.copy(q).slerp(b.quaternion,mx/w);b.quaternion.copy(_c0);hit=true}}q.copy(b.quaternion)}
 a._soft=hit;if(hit)a.obj.updateMatrixWorld(true)}
 // what the easing left inside somebody comes out again: only the last centimetres, so nothing jumps
 for(const [a,b] of PAIRS)if(a._soft||b._soft){read(a);read(b)}for(let q=0;q<2;q++)for(const [a,b] of PAIRS)if(a._soft||b._soft)for(const [x,y] of [[a,b],[b,a]])for(const sd of ['Left','Right']){armOut(x,sd,y,false);legOut(x,sd,y)}
 for(const [a,b] of PAIRS)if(a._soft||b._soft)limbs(a,b);
 for(const a of list)if(a._soft)human(a),read(a);
 for(const [a,b] of PAIRS)if(a._soft||b._soft)for(const sd of SD){handOut(a,sd,b);handOut(b,sd,a)}
 for(const a of list)if(a._soft){const L=a._calm;for(const k in L)if(a.bones[k])L[k].copy(a.bones[k].quaternion);if(a.afterContact)a.afterContact()}}
const V_=V;
// an arm that a game put somewhere after all of that (a hand on a stick), kept out of whoever is near
export function clearArm(a,sd){for(const [x,y] of PAIRS)if(x===a||y===a){const o=x===a?y:x;if(!o._J||!a._J)continue;armOut(a,sd,o,false);limbs(a,o);armOut(a,sd,o,false)}}
// how deep a man's forearms and elbows are in somebody's body
function armIn(a,o){let m=0;const p=a._J.p,k=a.body.k;for(const sd of ['Left','Right']){for(const u of [.3,.6,1]){e3.lerpVectors(p[sd+'ForeArm'],p[sd+'Hand'],u);m=Math.max(m,outOf(o,e3,.022*k,e1))}m=Math.max(m,outOf(o,p[sd+'ForeArm'],.03,e1))}return m}
function move(a,n,d){if(!d)return;a.obj.position.addScaledVector(n,d);a._mv=true;const J=a._J;for(const k in J.p)J.p[k].addScaledVector(n,d);J.top.addScaledVector(n,d);J.hc.addScaledVector(n,d);J.low.addScaledVector(n,d)}
// a ball being dribbled goes round a leg, never through it: moved out sideways from his thighs, shins and body (p is changed)
export function offLegs(a,p,r){if(!a.body)return p;read(a);const J=a._J.p,k=a.body.k;for(let n=0;n<2;n++){for(const sd of ['Left','Right'])for(const [A,B,q] of [[J[sd+'UpLeg'],J[sd+'Leg'],a.body.th],[J[sd+'Leg'],J[sd+'Foot'],a.body.sh]]){
  _u.subVectors(B,A);const t=clamp(_d.subVectors(p,A).dot(_u)/_u.lengthSq(),0,1);_c.copy(A).addScaledVector(_u,t);_d.subVectors(p,_c);const R=q*k+r,l=_d.length();if(l>=R)continue;_d.y=0;let h=_d.length();if(h<.015){_d.copy(J.LeftUpLeg).sub(J.RightUpLeg).setY(0).multiplyScalar(sd==='Left'?1:-1);h=_d.length()||1}const dy=p.y-_c.y,w=Math.sqrt(Math.max(0,R*R-dy*dy));if(w>h)p.addScaledVector(_d.divideScalar(h),w-h)}
 outOf(a,p,r*.9,_e5);p.x=_e5.x;p.z=_e5.z}return p}
const _e5=V();
// the ball never sits inside anybody: out of every body near it, arms left alone because they may be holding it
export function clearOf(list,p,r){for(const a of list)if(a.body&&a.obj.visible&&a.obj.position.distanceToSquared(p)<6)offLegs(a,p,r);return p}
// for the tests: how deep anything is in anything right now, in centimetres (what the solver would still have to push)
export function overlap(list){let sw='';const L=list.filter(a=>a.body&&a.obj.visible&&a.obj.parent);let self=0,pair=0,who='',part='';for(const a of L){a.obj.updateMatrixWorld(true);read(a)}
 const arm=(a,o,own)=>{let m=0;for(const sd of ['Left','Right']){const p=a._J.p;for(const u of [.3,.6,1]){e3.lerpVectors(p[sd+'ForeArm'],p[sd+'Hand'],u);m=Math.max(m,outOf(o,e3,.022*a.body.k,e1))}if(!own)m=Math.max(m,outOf(o,p[sd+'ForeArm'],.03,e1))}return m},leg=(a,o)=>{let m=0;for(const sd of ['Left','Right']){const p=a._J.p;for(const u of [0,.35,.7,1]){e3.lerpVectors(p[sd+'Leg'],p[sd+'Foot'],u);m=Math.max(m,outOf(o,e3,.035*a.body.k,e1))}}return m};
 for(const a of L){const m=arm(a,a,true);if(m>self){self=m;sw=a.k||''}}for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j];if(a.obj.position.distanceToSquared(b.obj.position)>5)continue;for(const [x,y] of [[a,b],[b,a]]){const q=[arm(x,y),leg(x,y),outOf(y,x._J.p.Spine1,.10,e1),outOf(y,x._J.hc,x.body.hd*.85,e1)],m=Math.max(...q);if(m>pair){pair=m;who=(x.k||i)+'>'+(y.k||j);part=['arm','leg','body','head'][q.indexOf(m)]}}}return {self:+(self*100).toFixed(1),pair:+(pair*100).toFixed(1),who,sw,part}}
// how deep a ball is inside anybody (not counting the hands and forearms that hold it), in centimetres
export function ballIn(list,p,r){let m=0;for(const a of list){if(!a.body||!a.obj.visible||!a.obj.parent||a.obj.position.distanceToSquared(p)>6)continue;read(a);const J=a._J.p,k=a.body.k;m=Math.max(m,outOf(a,p,r*.85,e1));for(const sd of ['Left','Right'])for(const [x,y,q] of [[J[sd+'UpLeg'],J[sd+'Leg'],a.body.th*.8],[J[sd+'Leg'],J[sd+'Foot'],a.body.sh*.8],[J[sd+'Arm'],J[sd+'ForeArm'],a.body.ar*.8]])m=Math.max(m,q*k+r*.9-nearest(x,y,p,s0.copy(p).setY(p.y+.001)))}return +(m*100).toFixed(1)}
const s0=V();
