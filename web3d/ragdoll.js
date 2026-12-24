// A real fall. When a man is hit, knocked out or loses his feet, the recording stops and physics takes over: seventeen points with the
// weight each part of a body really has (de Leva's segment masses), joined by bones that cannot stretch and joints that only bend the way
// they bend, moved by gravity, by whatever hit him and by the ground's friction. He is not limp: muscle tone pulls him toward a brace,
// so he tucks and gets his arms out. Two men in a tackle are solved together, so momentum decides who goes where.
import {joints as human} from './joints.js';
import * as THREE from 'three';
const V=()=>new THREE.Vector3(),clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),G=9.81;
const PT=['LeftUpLeg','RightUpLeg','Spine1','Neck','Head','LeftArm','RightArm','LeftForeArm','RightForeArm','LeftHand','RightHand','LeftLeg','RightLeg','LeftFoot','RightFoot','LeftToeBase','RightToeBase'];
const MASS=[16,16,12,5,7,7,7,2.2,2.2,1.4,1.4,9,9,3,3,.7,.7],RAD=[.115,.115,.13,.08,.115,.10,.10,.05,.05,.035,.035,.065,.065,.05,.05,.03,.03];
const RIGID=[[0,1],[0,2],[1,2],[2,3],[2,5],[2,6],[3,5],[3,6],[5,6],[3,4],[5,7],[7,9],[6,8],[8,10],[0,11],[11,13],[1,12],[12,14],[13,15],[14,16]];
// a joint's reach: the two ends of a pair of bones, as shares of their full length
const REACH=[[5,9,7,.30],[6,10,8,.30],[0,13,11,.40],[1,14,12,.40]];
// body parts that bump into other men's: a line between two points and how thick it is
const PARTS=[[2,3,.150],[5,6,.105],[0,1,.130],[0,2,.135],[1,2,.135],[4,4,.125],[0,11,.080],[1,12,.080],[11,13,.055],[12,14,.055],[5,7,.050],[6,8,.050],[7,9,.040],[8,10,.040]];
const a_=V(),b_=V(),c_=V(),d_=V(),n1=V(),n2=V(),m4=new THREE.Matrix4(),q1=new THREE.Quaternion(),q2=new THREE.Quaternion();
const basis=(q,dir,pole)=>{const y=a_.copy(dir).normalize(),z=b_.copy(pole).addScaledVector(y,-pole.dot(y));if(z.lengthSq()<1e-8)z.set(y.y,-y.x,.01);z.normalize();c_.crossVectors(y,z);m4.makeBasis(c_,y,z);return q.setFromRotationMatrix(m4)};
const now=ath=>{ath.obj.updateMatrixWorld(true);return PT.map(n=>V().setFromMatrixPosition(ath.bones[n].matrixWorld))};
// keep a note of where his joints were a frame ago, so that a fall starts with the speed every limb already has
export function remember(ath,dt){const a=ath._is,b=ath._wasP||PT.map(()=>V());PT.forEach((n,i)=>b[i].setFromMatrixPosition(ath.bones[n].matrixWorld));ath._was=a?{p:a,dt}:null;ath._wasP=a||null;ath._is=b}
export function ragdoll(ath,{vel=null,mass=90,spin=0,brace=1,mu=.8,floor=0,tone=1,tuck=null,pitch=null,buckle=0,wall=0}={}){
 const p=now(ath),N=p.length,k=mass/99.9,R={ath,p,o:p.map(v=>v.clone()),w:MASS.map(m=>1/(m*k)),v:p.map(()=>V()),t:0,mu,floor,tone,brace,grips:[],mass,hits:[],still:0,buckle,wall};
 const w=ath._was,ok=w&&w.dt>0&&w.p[0].distanceTo(p[0])<.6&&w.p[0].distanceToSquared(p[0])>0,mv=V();if(ok){const h=V().addVectors(p[0],p[1]).sub(w.p[0]).sub(w.p[1]).multiplyScalar(.5/w.dt);p.forEach((x,i)=>{R.v[i].subVectors(x,w.p[i]).divideScalar(w.dt).sub(h).clampLength(0,7)});mv.copy(h).clampLength(0,10)}
 if(vel)mv.copy(vel);for(const v of R.v)v.add(mv);
 // pitch: a turn over his own centre, the way he is driving (his chest gains that much for every metre it is above his hips)
 if(pitch)p.forEach((x,i)=>R.v[i].addScaledVector(pitch,x.y-p[0].y));
 if(spin){const c=V().copy(p[2]);p.forEach((x,i)=>{d_.subVectors(x,c);R.v[i].x+=d_.z*spin;R.v[i].z-=d_.x*spin})}
 R.L=RIGID.map(([i,j])=>p[i].distanceTo(p[j]));const seg=(i,j)=>R.L[RIGID.findIndex(x=>x[0]===i&&x[1]===j)];R.full=REACH.map(([a,,m,],i)=>seg(a,m)+[seg(7,9),seg(8,10),seg(11,13),seg(12,14)][i]);
 const T=(seg(0,2)+seg(1,2))/2+(seg(2,5)+seg(2,6))/2;R.trunk=T;R.size=ath.body?ath.body.k:1;R.pole=[V(),V(),V(),V()];R.base={};R.C={};
 // the turn every bone has over and above what the points say, kept for the whole fall: nothing jumps when physics takes over
 R.first=1;frames(R);for(const n in R.base){ath.bones[n].getWorldQuaternion(q1);R.C[n]=R.base[n].clone().invert().multiply(q1)}R.first=0;
 // the arm that has the ball stays wrapped round it
 R.tuck=[];if(tuck){const e=tuck==='L'?7:8,h=tuck==='L'?9:10;R.keep=[e,h];for(const j of [2,3,5,6]){R.tuck.push([h,j,p[h].distanceTo(p[j])],[e,j,p[e].distanceTo(p[j])])}}
 ath.rag=R;ath._from=null;ath.mv=null;return R}
// which way each part faces, worked out from the points
const F_={p:V(),pz:V(),c:V(),cz:V(),x:V()};
function frames(R){const p=R.p,B=R.base,Q=n=>B[n]||(B[n]=new THREE.Quaternion());
 F_.x.subVectors(p[0],p[1]);F_.p.copy(p[2]).addScaledVector(p[0],-.5).addScaledVector(p[1],-.5);F_.pz.crossVectors(F_.x,F_.p).normalize();F_.p.normalize();basis(Q('Hips'),F_.p,F_.pz);
 F_.x.subVectors(p[5],p[6]);F_.c.subVectors(p[3],p[2]);F_.cz.crossVectors(F_.x,F_.c).normalize();F_.c.normalize();basis(Q('Spine1'),F_.c,F_.cz);
 Q('Spine').copy(B.Hips).slerp(B.Spine1,.45);Q('Spine2').copy(B.Spine1);Q('LeftShoulder').copy(B.Spine1);Q('RightShoulder').copy(B.Spine1);
 d_.subVectors(p[4],p[3]);const hd=V().copy(d_);basis(Q('Head'),hd,F_.cz);Q('Neck').copy(B.Spine1).slerp(B.Head,.5);
 // arms and legs: the plane of the elbow or the knee, held steady while the limb is straight
 const limb=(i,a,m,e,up,lo,zf,sg)=>{const u=V().subVectors(p[m],p[a]).normalize(),l=V().subVectors(p[e],p[m]).normalize(),bend=V().crossVectors(u,l),s=bend.length(),P=R.pole[i];const nat=V().subVectors(u,l);nat.addScaledVector(u,-nat.dot(u));if(P.lengthSq()<.5)P.copy(zf).multiplyScalar(sg);P.addScaledVector(u,-P.dot(u)).normalize();if(s>.12){nat.normalize();P.lerp(nat,clamp((s-.12)*2,0,R.first?1:.35)).normalize()}basis(Q(up),u,P);const P2=V().copy(P).addScaledVector(l,-P.dot(l));basis(Q(lo),l,P2);return P2};
 limb(0,5,7,9,'LeftArm','LeftForeArm',F_.cz,-1);limb(1,6,8,10,'RightArm','RightForeArm',F_.cz,-1);Q('LeftHand').copy(B.LeftForeArm);Q('RightHand').copy(B.RightForeArm);
 const s1=limb(2,0,11,13,'LeftUpLeg','LeftLeg',F_.pz,1),s2=limb(3,1,12,14,'RightUpLeg','RightLeg',F_.pz,1);
 basis(Q('LeftFoot'),d_.subVectors(p[15],p[13]).clone(),V().subVectors(p[11],p[13]));basis(Q('RightFoot'),d_.subVectors(p[16],p[14]).clone(),V().subVectors(p[12],p[14]))}
const push=(R,i,j,L,k=1)=>{const p=R.p,wa=R.w[i],wb=R.w[j];d_.subVectors(p[i],p[j]);const l=d_.length()||1e-6,g=(l-L)/l*k/(wa+wb);p[i].addScaledVector(d_,-g*wa);p[j].addScaledVector(d_,g*wb)};
const toward=(R,i,x,k)=>{R.p[i].lerp(x,k)};
// where the arms and legs want to go: in front of the chest to catch himself, knees a little bent
const BR={7:[.27,-.10,.20],8:[-.27,-.10,.20],9:[.20,.10,.42],10:[-.20,.10,.42]},BK={7:[.34,-.16,-.10],8:[-.34,-.16,-.10],9:[.44,-.34,.06],10:[-.44,-.34,.06]};
const LF={11:[.11,-.42,.05],12:[-.11,-.42,.02],13:[.15,-.84,.02],14:[-.13,-.83,-.03]};
// legs that give way under him: the knees go forward, the seat goes down between the heels
const GO={11:[.14,-.26,.33],12:[-.14,-.26,.30],13:[.14,-.52,-.02],14:[-.14,-.52,-.06]};
const LG={11:[.12,-.36,.22],12:[-.12,-.38,.12],13:[.14,-.74,.02],14:[-.14,-.76,-.10]};
/* grip: a hand holds on to somebody. R.grips.push({i: 9 or 10 (left, right hand), to: his ragdoll, at: which point of his, len, until}) */
export function step(rags,dt,others=[]){if(!rags.length)return;const n=Math.max(1,Math.ceil(dt/.0084)),h=dt/n;if(rags[0]._n!==rags.length)rags[0]._E=null;
 for(let s=0;s<n;s++){for(const R of rags){R.t+=h;const down=R.on&&(R.on[0]||R.on[1]||R.on[2]||R.on[5]||R.on[6]),damp=down?Math.exp(-h*(R.t>1.1?5:1.2)):1;R.p.forEach((x,i)=>{R.o[i].copy(x);const v=R.v[i];v.y-=G*h;v.multiplyScalar(damp);x.addScaledVector(v,h)})}
  if(rags[0]._E==null){let e=0;for(const R of rags)R.p.forEach((x,i)=>{const v=R.v[i];e+=(.5*((v.x*v.x+v.z*v.z)+(v.y+G*h)**2)+G*(R.o[i].y-R.floor))/R.w[i]});rags[0]._E=e;rags[0]._n=rags.length}
  for(const R of rags){R.on0=R.on;R.on=[];muscles(R,h)}
  for(let it=0;it<7;it++){for(const R of rags)joints(R);
   for(const R of rags)for(const g of R.grips){if(R.t>g.until||g.off)continue;const O=g.to;d_.subVectors(R.p[g.i],O.p[g.at]);const l=d_.length();if(l>g.len+.75){g.off=1;continue}if(l>g.len){const wa=R.w[g.i],wb=O.w[g.at],k=(l-g.len)/l*clamp((R.t-(g.from||0))/.16,.05,1)*.7/(wa+wb);R.p[g.i].addScaledVector(d_,-k*wa);O.p[g.at].addScaledVector(d_,k*wb)}}
   for(let i=0;i<rags.length;i++)for(let j=i+1;j<rags.length;j++)bump(rags[i],rags[j]);
   for(const R of rags){for(const o of others)if(o._J&&o!==R.ath)post(R,o);ground(R)}}
  // bones first: whatever is still pulling at him, they keep their length
  for(let q=0;q<4;q++){if(q<3)for(let i=0;i<rags.length;i++)for(let j=i+1;j<rags.length;j++)bump(rags[i],rags[j]);for(const R of rags){RIGID.forEach(([i,j],b)=>push(R,i,j,R.L[b]));if(q<3)ground(R)}}
  // pushing his bones apart and out of the ground must not lift his weight either: what it gained that way is taken off him again
  for(const R of rags){let m=0,y=0;R.p.forEach((x,i)=>{const w=1/R.w[i];m+=w;y+=w*(x.y-R.o[i].y)});const e=y/m-(Math.max(0,(R.up0||0)-G*R.t)+(rags.length>1?.6:.1))*h;if(e>0)for(const x of R.p)x.y-=e}
  for(const R of rags){let e=0,m=0;for(const i in R.on)m+=1/R.w[i];const f=m?R.mu*G*h*Math.min(5,R.mass/m):0;R.p.forEach((x,i)=>{const v=R.v[i].subVectors(x,R.o[i]).divideScalar(h).clampLength(0,14);if(R.on[i]&&v.y>.25)v.y=.25;/* (turf, ice and canvas give nothing back) */if(v.y>0&&i>10&&x.y-R.floor>.22*R.size&&(x.y-R.floor>.30*R.size&&x.y-R.floor<1.4*R.size||R.on[2]||R.on[3]||R.on[4]||R.on[5]||R.on[6]||R.on[0]||R.on[1]))v.y*=Math.exp(-h*45);/* (and the legs of a man who lies there do not swing up over him) */if(R.on[i]&&f){const l=Math.hypot(v.x,v.z);if(l>1e-6){const k=Math.max(0,1-f/l);v.x*=k;v.z*=k}}e+=v.lengthSq()});R.still=e<.5?R.still+h:0}
  law(rags,h)}
 for(const R of rags)pose(R);if(rags.length>1)for(const R of rags)lay(R,rags)}
// a hand that has hold of a man lies along him: it bends at the wrist where it would otherwise go straight on into his leg or his side
const w0=V(),tip=V(),dir=V(),dr=V(),HB=[['LeftHand','LeftForeArm',7,9],['RightHand','RightForeArm',8,10]];
function lay(R,rags){const a=R.ath,L=.15*R.size;for(const [hn,fn,e,w] of HB){const H=a.bones[hn],A=a.bones[fn];if(!H||!A)continue;w0.setFromMatrixPosition(H.matrixWorld);dir.subVectors(w0,tip.setFromMatrixPosition(A.matrixWorld)).normalize();dr.copy(dir);let hit=0;
  for(let q=0;q<4;q++)for(const O of rags){if(O===R)continue;const b=O.ath.body;for(const [c,d,r0] of PARTS){if(c===7||c===8)continue;const r=(c===0&&d===11||c===1&&d===12)&&b&&b.th?b.th*1.12:r0*O.size;for(const at of [1,.55]){tip.copy(w0).addScaledVector(dir,L*at);const l=c===d?tip.distanceTo(n2.copy(O.p[c])):tip.distanceTo(onto(tip,O.p[c],O.p[d],n2)),m=r+.018-l;if(m<=0||l<1e-4)continue;hit=1;tip.addScaledVector(n1.subVectors(tip,n2).divideScalar(l),m);dir.subVectors(tip,w0).normalize()}}}
  if(!hit)continue;const an=dr.angleTo(dir);if(an<.02)continue;q1.setFromUnitVectors(dr,dir);if(an>1.3)q1.slerp(q2.identity(),1-1.3/an);H.getWorldQuaternion(q2);q1.multiply(q2);A.getWorldQuaternion(q2);H.quaternion.copy(q2.invert().multiply(q1));H.updateMatrixWorld(true)}}
// the law of the thing: after a hit nobody gains energy. What the solver would add by pulling bodies apart is taken out again, and a body's
// own tissue soaks up its tumbling (the speed of its parts about its centre)
const cv=V();
function law(rags,h){let C=0,K=0,U=0;for(const R of rags){let m=0;cv.set(0,0,0);R.p.forEach((x,i)=>{const w=1/R.w[i];m+=w;cv.addScaledVector(R.v[i],w);U+=w*G*(x.y-R.floor)});cv.divideScalar(m);if(R.up0==null)R.up0=cv.y;{const c=Math.max(0,R.up0-G*R.t)+(rags.length>1?.6:.1);if(cv.y>c){for(const v of R.v)v.y-=cv.y-c;cv.y=c}}/* a man on his way down does not go up again, unless somebody drives him up */R.cv=(R.cv||V()).copy(cv);C+=.5*m*cv.lengthSq();const k=Math.exp(-h*(R.t<.25?.8:R.t<1.5?2.6:2.6+(R.t-1.5)*9));R.p.forEach((x,i)=>{K+=.5/R.w[i]*R.v[i].sub(cv).multiplyScalar(k).lengthSq()})}
 const L=rags[0],over=C+K+U-L._E;let f=1,g=1;if(over>0){const r=Math.max(0,K-over);f=K>1e-6?Math.sqrt(r/K):0;const left=over-(K-r);if(left>0&&C>1e-6)g=Math.sqrt(Math.max(0,C-left)/C);K=r;C*=g*g}
 for(const R of rags)for(const v of R.v)v.multiplyScalar(f).addScaledVector(R.cv,g);L._E=C+K+U}
function muscles(R,h){const p=R.p,t=R.t;frames(R);const back=F_.cz.y>.15,X=V().subVectors(p[5],p[6]).normalize();const k0=R.tone*(t<.12?.02:t<.9?.05:.018*Math.max(0,1-(t-.9)/.9))*h*120;const tot=V(),put=(m,c,up,z,k)=>{for(const i in m){if(R.grips.some(g=>!g.off&&t<g.until&&(g.i==i||g.i-2==i)))continue;if(R.keep&&R.keep.includes(+i))continue;const o=m[i];d_.copy(c).addScaledVector(X,o[0]*R.size).addScaledVector(up,o[1]*R.size).addScaledVector(z,o[2]*R.size);d_.y=(m===GO||m===LG)&&i>12?Math.max(R.floor+RAD[i]*R.size,Math.min(d_.y,p[i].y)):Math.max(m===LF?Math.min(d_.y,R.floor+.14*R.size):d_.y,R.floor+RAD[i]*R.size);/* (legs that give way: the seat comes down to the feet, the feet do not come up to the seat) *//* (he does not push a foot or a hand through the ground: it would throw him back up) */d_.sub(p[i]).multiplyScalar(k);p[i].add(d_);tot.addScaledVector(d_,-1/R.w[i])}};
 const Y=V().copy(F_.c),Zc=V().copy(F_.cz),Yp=V().copy(F_.p),Zp=V().copy(F_.pz);put(back?BK:BR,V().lerpVectors(p[2],p[3],.6),Y,Zc,k0*R.brace);
 // once his head or his chest is on the ground nothing holds his hips up: he straightens out and lies down, wherever his weight was going
 const dn=R.on0&&(R.on0[2]||R.on0[3]||R.on0[4]||R.on0[5]||R.on0[6]),hy=(p[0].y+p[1].y)/2-R.floor,flat=dn&&t>.25;const go=!flat&&t<R.buckle;put(flat?LF:go?GO:LG,V().addVectors(p[0],p[1]).multiplyScalar(.5),Yp,Zp,flat?Math.max(k0,R.tone*.03*h*120*(t<1.8?1:0))*.45:go?h*120*.075:k0*.55);
 if(flat&&hy>.26*R.size&&t<2.6){d_.addVectors(p[0],p[1]).multiplyScalar(.5).sub(p[2]);d_.y=0;if(d_.lengthSq()<.0025)d_.set(R.cv?R.cv.x:0,0,R.cv?R.cv.z:0);if(d_.lengthSq()<1e-5)d_.copy(X).setY(0);d_.normalize().multiplyScalar(h*1.4*Math.min(1,(hy-.2)*3));d_.y=-h*.8;for(const i of [0,1])p[i].add(d_);d_.multiplyScalar(.6);for(const i of [11,12])p[i].add(d_)}
 // what the arms gain the trunk gives back (nobody pulls himself off the ground), and the chin stays tucked
 let m=0;for(const i of [0,1,2,3,5,6])m+=1/R.w[i];tot.divideScalar(m);if(t>.12&&tot.y>0)tot.y=0;/* (and his legs do not stand him up again on the way down) */for(const i of [0,1,2,3,5,6])p[i].add(tot);
 d_.copy(p[3]).addScaledVector(Y,R.L[9]*.94).addScaledVector(Zc,R.L[9]*(back?.42:.12)).sub(p[4]).multiplyScalar(t>1.8?.04:.16);p[4].add(d_);d_.multiplyScalar(-1/R.w[4]/m);for(const i of [0,1,2,3,5,6])p[i].add(d_)}
// a joint pushes both of its bones, each by its weight: the one moves, the other gives
const give=(R,i,j,n,g)=>{const a=R.w[i],b=R.w[j];R.p[i].addScaledVector(n,g*a/(a+b));R.p[j].addScaledVector(n,-g*b/(a+b))};
function joints(R){const p=R.p;for(const [i,j,l] of R.tuck)push(R,i,j,l,.5);RIGID.forEach(([i,j],q)=>push(R,i,j,R.L[q]));
 // the trunk folds and twists only so far
 for(const [i,j,lo,hi] of [[0,5,.80,1.03],[1,6,.80,1.03],[0,6,.80,1.10],[1,5,.80,1.10]]){const l=p[i].distanceTo(p[j]),a=lo*R.trunk*.97,b=hi*R.trunk;if(l<a)push(R,i,j,a,.6);else if(l>b)push(R,i,j,b,.6)}
 for(const i of [5,6]){const l=p[4].distanceTo(p[i]),a=.215*R.size;if(l<a)push(R,4,i,a,.6)}
 REACH.forEach(([a,e,m,lo],q)=>{const l=p[a].distanceTo(p[e]),f=R.full[q];if(l<f*lo)push(R,a,e,f*lo,.7);else if(l>f*.992)push(R,a,e,f*.992,.7)});
 // a knee does not bend forward or sideways, a thigh goes only a little way behind him, and the knees stay apart
 F_.x.subVectors(p[0],p[1]).normalize();a_.copy(p[2]).addScaledVector(p[0],-.5).addScaledVector(p[1],-.5).normalize();const z=n2.crossVectors(F_.x,a_).normalize();
 for(const [h,k,a] of [[0,11,13],[1,12,14]]){c_.subVectors(p[k],p[h]);const l=c_.length(),bk=c_.dot(z),up=c_.dot(a_),q=h?-1:1,side=c_.dot(F_.x)*q;if(bk<-.42*l)give(R,k,h,z,(-.42*l-bk)*.6);if(up>.45*l)give(R,k,h,a_,(.45*l-up)*.6);if(side>.62*l)give(R,k,h,F_.x,(.62*l-side)*.6*q);else if(side<-.28*l)give(R,k,h,F_.x,(-.28*l-side)*.6*q);
  // the knee's own front: in front of the line from hip to ankle
  b_.addVectors(p[h],p[a]).multiplyScalar(.5);const f=d_.subVectors(p[k],b_).dot(z),shin=c_.subVectors(p[a],p[k]).dot(z);if(f<0&&shin>0)give(R,k,a,z,Math.min(.05,-f)*.7)}
 for(const [i,j,d] of [[11,12,.165],[13,14,.13],[9,2,.17],[10,2,.17],[11,2,.26],[12,2,.26],[7,8,.24]]){if(p[i].distanceTo(p[j])<d*R.size)push(R,i,j,d*R.size,.5)}
 for(const [t,k,q] of [[15,11,18],[16,12,19]]){const a=t===15?13:14,s=p[a].distanceTo(p[k]),f=R.L[q],lo=Math.sqrt(s*s+f*f*.55),hi=Math.sqrt(s*s+f*f)+f*.75,l=p[t].distanceTo(p[k]);if(l<lo)push(R,t,k,lo,.5);else if(l>hi)push(R,t,k,hi,.5)}}
function ground(R){const p=R.p,o=R.o;
 // the ropes and the padded corners of a ring: he slides down the inside of them
 if(R.wall)for(let i=0;i<p.length;i++){const W=R.wall-RAD[i]*R.size,x=p[i];x.x=clamp(x.x,-W,W);x.z=clamp(x.z,-W,W);const c=Math.abs(x.x)+Math.abs(x.z)-(2*W-.34);if(c>0){x.x-=Math.sign(x.x)*c/2;x.z-=Math.sign(x.z)*c/2}}
 for(let i=0;i<p.length;i++){const r=(i===4&&R.ath.body?R.ath.body.hd:RAD[i])*R.size,g=R.floor+r-p[i].y;if(g>-.004)R.on[i]=1;if(g>0){p[i].y+=g;if(i<7&&g>.004&&R.v[i].y<-1.2)R.hits.push([i,-R.v[i].y]);const x=p[i].x-o[i].x,z=p[i].z-o[i].z,l=Math.hypot(x,z);if(l>1e-7){const f=Math.min(1,R.mu*g/l*1.4);p[i].x-=x*f;p[i].z-=z*f}}}}
// two falling men: every part of the one against every part of the other
function bump(A,B){if(A.p[2].distanceToSquared(B.p[2])>5)return;for(const [a,b,ra] of PARTS)for(const [c,d,rb] of PARTS){const m=(ra+(a===4?.03:0))*A.size+(rb+(c===4?.03:0))*B.size,l=a===b||c===d?point(A.p[a],A.p[b],B.p[c],B.p[d]):nearest2(A.p[a],A.p[b],B.p[c],B.p[d]);if(l>=m||l<1e-5)continue;
  d_.subVectors(n1,n2).divideScalar(l);const ta=share(A.p[a],A.p[b],n1),tb=share(B.p[c],B.p[d],n2),wa=A.w[a]*(1-ta)**2+(a===b?0:A.w[b]*ta*ta),wb=B.w[c]*(1-tb)**2+(c===d?0:B.w[d]*tb*tb),k=(m-l)*.6/(wa+wb);
  A.p[a].addScaledVector(d_,k*A.w[a]*(1-ta));if(a!==b)A.p[b].addScaledVector(d_,k*A.w[b]*ta);B.p[c].addScaledVector(d_,-k*B.w[c]*(1-tb));if(c!==d)B.p[d].addScaledVector(d_,-k*B.w[d]*tb)}}
const share=(a,b,x)=>{const l=a.distanceTo(b);return l<1e-5?0:clamp(a.distanceTo(x)/l,0,1)};
const s1=V(),s2=V(),s3=V();
function nearest2(p,q,r,s){s1.subVectors(q,p);s2.subVectors(s,r);s3.subVectors(p,r);const a=s1.dot(s1),e=s2.dot(s2),f=s2.dot(s3),c=s1.dot(s3),b=s1.dot(s2),dn=a*e-b*b;let u=dn>1e-9?clamp((b*f-c*e)/dn,0,1):0,t=(b*u+f)/e;if(t<0){t=0;u=clamp(-c/a,0,1)}else if(t>1){t=1;u=clamp((b-c)/a,0,1)}n1.copy(p).addScaledVector(s1,u);n2.copy(r).addScaledVector(s2,t);return n1.distanceTo(n2)}
const onto=(x,a,b,o)=>{s1.subVectors(b,a);const l=s1.lengthSq();return o.copy(a).addScaledVector(s1,l<1e-9?0:clamp(s2.subVectors(x,a).dot(s1)/l,0,1))};
function point(a,b,c,d){if(a===b){n1.copy(a);onto(a,c,d,n2)}else{n2.copy(c);onto(c,a,b,n1)}return n1.distanceTo(n2)}
// a man still on his feet is something to fall against
function post(R,o){const J=o._J.p;if(R.p[2].distanceToSquared(J.Hips)>3)return;for(const [a,b,ra] of PARTS)for(const [x,y,r] of [[J.Hips,J.Neck,.15],[J.LeftUpLeg,J.LeftLeg,.08],[J.LeftLeg,J.LeftFoot,.055],[J.RightUpLeg,J.RightLeg,.08],[J.RightLeg,J.RightFoot,.055]]){const m=(ra+r)*R.size,l=a===b?point(R.p[a],R.p[b],x,y):nearest2(R.p[a],R.p[b],x,y);if(l>=m||l<1e-5)continue;d_.subVectors(n1,n2).multiplyScalar((m-l)/l*.7);if(d_.y>0)d_.y*=.12;/* (he slides down a standing man, he does not lie on him) */const t=share(R.p[a],R.p[b],n1);R.p[a].addScaledVector(d_,1-t);if(a!==b)R.p[b].addScaledVector(d_,t)}}
// the skeleton follows the points
const ORD=['Hips','Spine','Spine1','Spine2','Neck','Head','LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'];
export function pose(R){const a=R.ath,p=R.p,W={};frames(R);a_.addVectors(p[0],p[1]).multiplyScalar(.5);a.obj.position.set(a_.x,R.floor,a_.z);a.obj.rotation.set(0,a.obj.rotation.y,0);a.model.position.set(0,a.lift||0,0);a.model.rotation.set(0,0,0);a.obj.updateMatrixWorld(true);
 for(const n of ORD){const b=a.bones[n];if(!b)continue;W[n]=R.base[n].clone().multiply(R.C[n]);const pn=b.parent.name.replace(/^mixamorig:?/,'');if(W[pn])q1.copy(W[pn]);else b.parent.getWorldQuaternion(q1);b.quaternion.copy(q1.invert().multiply(W[n]))}
 // the hips sit where the two hip joints say
 const H=a.bones.Hips;H.updateMatrixWorld(true);c_.setFromMatrixPosition(a.bones.LeftUpLeg.matrixWorld).add(d_.setFromMatrixPosition(a.bones.RightUpLeg.matrixWorld)).multiplyScalar(.5);b_.addVectors(p[0],p[1]).multiplyScalar(.5).sub(c_);H.getWorldPosition(c_).add(b_);H.parent.worldToLocal(c_);H.position.copy(c_);a.obj.updateMatrixWorld(true);human(a)}
// for the tests: stretch of the bones (share of length) and how far anything is under the ground (metres)
export const faults=R=>{let s=0,u=0;RIGID.forEach(([i,j],q)=>{s=Math.max(s,Math.abs(R.p[i].distanceTo(R.p[j])/R.L[q]-1))});R.p.forEach((x,i)=>{u=Math.max(u,R.floor+RAD[i]*R.size*.6-x.y)});return {stretch:s,under:u,t:R.t,still:R.still}};
