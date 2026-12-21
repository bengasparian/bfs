// Is every Flappy Dunk hoop reachable? Plans perfect runs (clean swishes only) with the game's own physics and hoop rules
// (web3d/flappy.js) by a beam search over when to tap, and reports any run that had no way through. Run: node research/flappy_fair.mjs
const G=24,F=7.6,BR=.34,H=.036,CE=9.65,FL=1.1,CEIL=9.65;const rand=(a,b)=>a+Math.random()*(b-a);
for(const LV of [1,2,3,4,5]){const D=(LV-1)/4;const RIM=.82-D*.2,SPD0=4.1+D*1.1,GAP=6.4-D*.4;let deaths=0,hoopsN=0,why={},spdD=[];
 for(let g=0;g<25;g++){let nx=7,ly=5;const hs=[];for(let i=0;i<60;i++){const mov=i>3&&Math.random()<D*.85?rand(.4,.8+D*.4):0,up=mov||(hs[i-1]||{}).mov?0.7:1.7,lo=Math.max(FL+1.6,ly-2),hi=Math.max(lo+.2,Math.min(CEIL-1.6,ly+up)),y0=rand(lo,hi);ly=y0;hs.push({x:nx,y0,ph:rand(0,6),mov});nx+=GAP*rand(.95,1.08)}
  let B=[{x:0,y:5,vy:F,spd:SPD0,T:0,k:0}],mk=0;
  for(let n=0;n<9000&&B.length&&mk<60;n++){const N=[];for(const q of B)for(const f of n%2?[0]:[0,1]){let{x,y,vy,spd,T,k}=q,dead=false;if(f)vy=F;for(let i=0;i<3&&!dead;i++){const d=H/3;vy-=G*d;const py=y;y+=vy*d;x+=spd*d;spd=Math.min(5.8,spd+d*.03);T+=d;if(y>CE){y=CE;vy=Math.min(vy,0)}if(y<0)dead=true;const h=hs[k];if(h){const hy=h.mov?h.y0+Math.sin(T*1.3+h.ph)*h.mov:h.y0,dx=x-h.x;for(const e of[-RIM,RIM])if(Math.hypot(dx-e,y-hy)<BR+.07)dead=true;if(py>hy&&y<=hy&&Math.abs(dx)<RIM-BR*.55)k++;else if(dx>RIM+BR)dead=true}}if(!dead)N.push({x,y,vy,spd,T,k})}
   const m=new Map();for(const r of N){const key=r.k+'|'+Math.round(r.y*8)+'|'+Math.round(r.vy*2);if(!m.has(key))m.set(key,r)}const pb=B;B=[...m.values()].sort((a,b)=>b.k-a.k).slice(0,3000);if(B.length)mk=Math.max(mk,B[0].k);else{deaths++;spdD.push(pb[0].spd.toFixed(1)+'@'+mk+' dy'+(hs[mk].y0-(hs[mk-1]||{y0:5}).y0).toFixed(1)+' mov'+hs[mk].mov.toFixed(1))}}
  hoopsN+=mk}
 console.log('level',LV,'clean-swish run impossible in',deaths,'of 25 runs of 60 hoops; hoops cleared',hoopsN,spdD.slice(0,6))}
