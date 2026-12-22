// plays Flappy Dunk by planning: a beam search over when to tap, with the game's own physics
window.flapbot=()=>{const G=24,F=7.6,BR=.34,H=.03,CE=9.65;let last=-9;
 const step=(s,fl,hs,RIM)=>{let{x,y,vy,spd,vxo,T,k,c}=s;if(fl)vy=F;for(let i=0;i<3;i++){const d=H/3;vy-=G*d;const py=y;y+=vy*d;x+=(spd+vxo)*d;vxo*=Math.exp(-d*1.6);T+=d;if(y>CE){y=CE;vy=Math.min(vy,0)}if(y<0)return null;
   const h=hs[k];if(h){const hy=h.mov?h.y0+Math.sin(T*1.3+h.ph)*h.mov:h.y0,dx=x-h.x;for(const e of[-RIM,RIM])if(Math.hypot(dx-e,y-hy)<BR+.1)return null;if(py>hy&&y<=hy&&Math.abs(dx)<RIM-BR*.6){k++;c+=10}else if(dx>RIM+BR)return null}}
  return{x,y,vy,spd,vxo,T,k,c,a:s.a}};
 const tick=()=>{const S=window.__bfs3dCur;if(!S||!S.state)return;const s=S.state();if(s.dead)return;requestAnimationFrame(tick);if(s.phase==='ready'){S.act.down();return}
  let B=[{...s,k:0,c:0,a:null}];const hs=s.hoops;let best=null;
  for(let n=0;n<70&&B.length;n++){const N=[];for(const q of B)for(const f of n%3===0?[0,1]:[0]){const r=step(q,f,hs,s.RIM);if(!r)continue;if(q.a===null)r.a=f;N.push(r)}
   const seen=new Map();for(const r of N){const h=hs[r.k];const key=r.k+'|'+Math.round(r.y*5)+'|'+Math.round(r.vy*1.2)+'|'+r.a;const v=r.c-(h?Math.abs(r.y-h.y0-1)*.1:0);if(!seen.has(key)||seen.get(key).v<v)seen.set(key,{r,v})}
   B=[...seen.values()].sort((a,b)=>b.v-a.v).slice(0,220).map(z=>z.r);if(B.length)best=B[0];if(best&&best.k>=2)break}
  if(best&&best.a===1)S.act.down()};tick()};
