// Plays whole three on three hockey games on web3d/rink.js: do the numbers look like hockey, does every level get harder, does anything ever
// get stuck or leave the ice? node tests/rink_sim.mjs [games]
import * as R from '../web3d/rink.js';
const N=+process.argv[2]||60,rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296},H=Math.hypot;let bad=0;
// a player with ordinary hands: skates at the net, passes when he is closed down, picks the open side, checks when he is close
function hands(G,m,r,k){const p=G.P[G.me],B=G.puck,I={x:0,z:0};if(G.phase==='face'){if(G.drop&&(m.f=(m.f||0)+1/60)>k.rt){R.draw(G);m.f=0}return I}m.t=(m.t||0)-1/60;const nr=Math.min(...G.P.filter(q=>q.t&&!(q.down>0)).map(q=>H(q.x-p.x,q.z-p.z)));
 if(B.by===p){const e=G.P.filter(q=>q.t).sort((a,b)=>H(a.x-p.x,a.z-p.z)-H(b.x-p.x,b.z-p.z))[0];let ax=-p.x*.05,az=-1;if(e.z<p.z&&H(e.x-p.x,e.z-p.z)<5)ax=p.x>e.x?.8:-.8;const l=H(ax,az);I.x=ax/l;I.z=az/l;const d=H(p.x,p.z+R.GZ);
  if(m.w>0){m.w-=1/60;if(m.w<=0){const g=G.g[1],s=g.x>0?-1:1,e_=()=>(r()+r()+r()-1.5)*2*k.err;R.shoot(G,p,{x:s*.70,y:r()<.62?1.06:.14,pw:.72,off:e_(),offY:e_()*.5})}}
  else if(d<k.range&&p.z>-R.GZ+1.5){m.w=.3;p.wind=.3}else if(nr<1.9&&m.t<=0){m.t=k.rt*2;const q=R.mateFor(G,p,0,-1);if(q&&R.lane(G,p,q)>.4)R.pass(G,p,q,.5);else R.deke(G,p,r()<.5?-1:1)}}
 else{m.w=0;const T=B.by?.35:.4,x=B.x+(B.by?B.by.vx:B.vx)*T,z=B.z+(B.by?B.by.vz:B.vz)*T+(B.by&&B.by.t?.6:0),d=H(x-p.x,z-p.z)||1;I.x=(x-p.x)/d;I.z=(z-p.z)/d;if(m.t<=0){m.t=k.rt*2;if(B.by&&B.by.t&&H(B.by.x-p.x,B.by.z-p.z)<1.8)R.check(G,p);else if(!has(G)){const q=R.nearest(G);if(q&&H(q.x-x,q.z-z)<H(p.x-x,p.z-z)-1.5)G.me=q.i}}}return I}
const has=G=>G.puck.by&&G.puck.by.t===0;
const K={beginner:{rt:.42,err:.30,range:9},decent:{rt:.30,err:.18,range:8},good:{rt:.22,err:.10,range:7}};
const run=(D,user,n)=>{const S={g:[0,0],sh:[0,0],w:0,ot:0,hits:0,pass:0,poke:0,steal:0,post:0,frz:0,crunch:0,t:0,block:0,top:0};for(let i=0;i<n;i++){const r=rng(i*7717+D*1e4+3),G=R.match({D,rnd:r}),m={};let k=0;for(;k<60*900&&!G.over;k++){R.step(G,1/60,user?hands(G,m,r,K[user]):null);for(const e of G.ev)if(e[0] in S&&typeof S[e[0]]==='number')S[e[0]]++;else if(e[0]==='frozen')S.frz++;G.ev.length=0;
   for(const p of G.P){S.top=Math.max(S.top,H(p.vx,p.vz));if(!(Math.abs(p.x)<=R.RW&&Math.abs(p.z)<=R.RL)){bad++;console.log('BAD  off the ice',p.x,p.z);G.over=true;break}}}
  if(k>=60*900){bad++;console.log('BAD  never ended',G.phase,G.clock)}S.t+=G.t;for(const t of [0,1]){S.g[t]+=G.s[t];S.sh[t]+=G.sh[t]}S.w+=G.s[0]>G.s[1];S.ot+=G.per>3;S.hits+=G.hits[0]+G.hits[1]}return S};
const only=process.env.D;let last=[];
for(const u of process.env.U?[process.env.U==='none'?null:process.env.U]:[null,'beginner','decent','good']){let row=[];for(const D of only?[+only]:[0,.25,.5,.75,1]){const S=run(D,u,N);row.push(S.w/N);
  if(process.argv[3]||!u)console.log((u||'computer').padEnd(9),'level',D*4+1,`goals ${(S.g[0]/N).toFixed(1)}-${(S.g[1]/N).toFixed(1)}, shots on ${(S.sh[0]/N).toFixed(1)}-${(S.sh[1]/N).toFixed(1)}, saves ${(100-100*(S.g[0]+S.g[1])/(S.sh[0]+S.sh[1])).toFixed(0)}%, passes ${(S.pass/N).toFixed(0)}, steals ${(S.steal/N).toFixed(0)}, pokes ${(S.poke/N).toFixed(1)}, hits ${(S.hits/N).toFixed(1)} (${(S.crunch/N).toFixed(1)} big), posts ${(S.post/N).toFixed(1)}, blocked ${(S.block/N).toFixed(1)}, whistles ${(S.frz/N).toFixed(1)}, overtime ${(100*S.ot/N).toFixed(0)}%, top speed ${S.top.toFixed(1)}`)}
 if(u)console.log(u.padEnd(9),'wins',row.map(x=>(x*100).toFixed(0).padStart(4)+'%').join(''))}
process.exit(bad?1:0);
