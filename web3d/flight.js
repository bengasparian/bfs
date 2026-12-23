// How a ball (or a puck) really moves: gravity, air drag that grows with the square of its speed, the sideways or upward push of its spin
// (Magnus), bounces that lose energy, rolling, posts, a net that gives. Aimed shots are solved for: the start speed that takes it to the
// spot at the right time through all of that. Sizes and coefficients are the real ones (Goff and Carre 2009 for a soccer ball).
import * as THREE from 'three';
const G=9.81,RHO=1.2,V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export const BALLS={soccer:{m:.43,r:.11,cd:.22,cl:.9,e:.62,mu:.35,roll:.9},puck:{m:.17,r:.0127,cd:.45,cl:0,e:.18,mu:.05,roll:.5,area:.0019},football:{m:.41,r:.10,cd:.17,cl:0,e:.55,mu:.4,roll:3}};
const _a=V(),_s=V();
export function flight(kind,p0){const B=BALLS[kind],A=B.area||Math.PI*B.r*B.r,KD=.5*RHO*B.cd*A/B.m,KL=.5*RHO*B.cl*A*B.r/B.m,F={p:p0.clone(),v:V(),w:V(),B,t:0,ground:B.r,rest:false};   // w: spin, radians a second
 const acc=(v,w,o)=>{o.copy(v).multiplyScalar(-KD*v.length());o.y-=G;if(KL)o.addScaledVector(_s.crossVectors(w,v),KL);return o};
 // free flight for t seconds from p with speed v (used to aim)
 const run=(p,v,w,T,n)=>{const h=T/n;for(let i=0;i<n;i++){acc(v,w,_a);p.addScaledVector(v,h).addScaledVector(_a,h*h/2);v.addScaledVector(_a,h)}return p};
 F.aim=(to,T,w)=>{if(w)F.w.copy(w);F.v.subVectors(to,F.p).divideScalar(T);F.v.y+=G*T/2;for(let k=0;k<6;k++){const q=run(F.p.clone(),F.v.clone(),F.w,T,40);F.v.addScaledVector(q.sub(to),-1/T)}return F};
 F.path=(T,n)=>{const p=F.p.clone(),v=F.v.clone(),L=[p.clone()];for(let i=1;i<n;i++)L.push(run(p,v,F.w,T/(n-1),4).clone());return L};
 // off something: n the way its surface faces, e how much of the speed comes back, f how much is lost along it
 F.off=(n,e=B.e,f=.2)=>{const d=F.v.dot(n);if(d<0){F.v.addScaledVector(n,-(1+e)*d);_s.copy(F.v).addScaledVector(n,-F.v.dot(n));F.v.addScaledVector(_s,-f);F.w.multiplyScalar(.4)}return -d};
 F.step=dt=>{F.t+=dt;let hit=0;for(let k=0,n=Math.max(1,Math.ceil(dt/.006)),h=dt/n;k<n;k++){acc(F.v,F.w,_a);if(F.p.y<=F.ground+.002&&Math.abs(F.v.y)<.35){F.v.y=0;F.p.y=F.ground;_a.y=0;const s=Math.hypot(F.v.x,F.v.z),g=Math.max(0,1-B.roll*h/Math.max(s,1e-4));F.v.x*=g;F.v.z*=g}
   F.p.addScaledVector(F.v,h);F.v.addScaledVector(_a,h);
   if(F.p.y<F.ground&&F.v.y<0){hit=Math.max(hit,-F.v.y);F.p.y=F.ground;const j=(1+B.e)*-F.v.y,s=Math.hypot(F.v.x,F.v.z),g=Math.max(0,1-Math.min(.3,B.mu*j/Math.max(s,1e-4)));F.v.x*=g;F.v.z*=g;F.v.y*=-B.e;F.w.multiplyScalar(.6)}
   if(F.net)F.net(F,h)}
  return hit};
 // it turns the way it rolls or spins
 F.turn=(m,dt)=>{if(F.p.y<=F.ground+.003){_s.set(F.v.z,0,-F.v.x);const s=_s.length();if(s>.02)m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(_s.divideScalar(s),s/B.r*dt))}else{const s=F.w.length();if(s>.1)m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(_s.copy(F.w).divideScalar(s),s*dt))}};
 return F}
// a goal with a net (the mouth on z = 0, the field on the plus side): posts and bar ring, the net gives and holds it. Gives back what it did
export function goalNet(F,{w,h,depth,post=.06,slope=0}){const r=F.B.r;F.held=0;const L=V();
 F.net=(f,dt)=>{const p=f.p,v=f.v,x=Math.abs(p.x),sx=Math.sign(p.x)||1,R=post+r;
  // the two posts and the bar
  if(p.y<h+post){const dx=x-w/2-post,d=Math.hypot(dx,p.z);if(d<R&&d>1e-4){L.set(sx*dx/d,0,p.z/d);if(v.dot(L)<0){f.rang=f.off(L,.6,.1)}p.x=sx*(w/2+post)+L.x*R;p.z=L.z*R}}
  if(x<w/2+post){const dy=p.y-h-post,d=Math.hypot(dy,p.z);if(d<R&&d>1e-4){L.set(0,dy/d,p.z/d);if(v.dot(L)<0){f.rang=f.off(L,.6,.1)}p.y=h+post+L.y*R;p.z=L.z*R}}
  // inside: the netting stops it like a spring full of holes, and it drops
  if(p.z<-r&&(f.inside||x<w/2&&p.y<h)){f.inside=1;const bk=-(depth-slope*Math.max(0,p.y))+r;if(p.z<bk){f.held=bk-p.z;v.z+=(260*f.held-13*v.z)*dt;const g=Math.exp(-dt*7);v.x*=g;v.y*=g}else f.held*=Math.exp(-dt*6);
   if(x>w/2-r){const o=x-w/2+r;v.x+=(-sx*240*o-11*v.x)*dt;v.z*=Math.exp(-dt*4)}if(p.y>h-r&&v.y>0){v.y+=(-240*(p.y-h+r)-11*v.y)*dt}if(v.z>0&&p.z>-r-.05){v.z*=-.1}}};return F}
