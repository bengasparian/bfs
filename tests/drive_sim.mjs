// Plays thousands of drives of BFS Football with a steady computer player, and checks that the numbers look like football and that
// every level is harder than the last. node tests/drive_sim.mjs [drives]
import * as G from '../web3d/gridiron.js';
const N=+process.argv[2]||160,rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
const bad=[];let last=99;const T0=Date.now();
const only=process.env.D;for(const D of only?[+only]:[0,.25,.5,.75,1]){const S={td:0,fg:0,pts:0,plays:0,att:0,cmp:0,yds:0,int:0,sack:0,run:0,ryd:0,pbu:0,inc:0,away:0,big:0,time:0};const by={},cov={};
 for(let i=0;i<N;i++){const r=rng(i*977+D*1e4),d=G.drive({yl:25});while(!d.over&&d.n<40){const fd=100-d.yl+17;if(d.down===4&&d.dist>2&&fd<=52){S.fg++;S.pts+=3;break}
   const pool=G.PLAYS.filter(p=>d.dist<=2?p.t!=='deep':d.dist>10?p.t!=='run':true),pl=pool[Math.floor(r()*pool.length)],def=G.callDefence(r,{D,down:d.down,dist:d.dist,yl:d.yl});
   const P=G.newPlay({yl:d.yl,bx:d.bx,play:pl.k,flip:r()<.5,def,D,rnd:r});G.snap(P);const m={};let th=0;for(let k=0;k<60*14&&!P.res;k++){const q=G.bot(P,m,1/60,{react:.4,noise:.7,rnd:r});if(q.throw&&G.throwTo(P,q.throw[0],q.throw[1]))th=1;if(q.away)G.throwAway(P);G.step(P,1/60,q)}
   if(!P.res){bad.push('a play never ended: '+pl.k+' '+def);break}
   S.plays++;const y0=d.yl;G.after(d,P);const y=P.res.k==='td'?100-y0:d.gain,b=by[pl.k]=by[pl.k]||[0,0],cv=cov[def]=cov[def]||[0,0];b[0]++;b[1]+=y;cv[0]++;cv[1]+=y;if(y>=20)S.big++;
   if(pl.run){S.run++;S.ryd+=y}else{if(P.res.k==='sack')S.sack++;else if(P.res.k==='away')S.away++;else if(th){S.att++;if(P.done){S.cmp++;S.yds+=y;S.air=(S.air||0)+P.done.air;S.sep=(S.sep||0)+Math.min(6,P.done.dd)}if(P.res.k==='int')S.int++;if(P.res.k==='pbu'){S.pbu++;if(P.res.lane)S.lane=(S.lane||0)+1};if(P.res.k==='inc')S.inc++}}
   S.time+=P.t}
  if(d.over==='td'){S.td++;S.pts+=7}}
 const p=S.pts/N,c=S.cmp/S.att;console.log(`D ${D}: ${p.toFixed(2)} points a drive, TD ${(S.td/N*100).toFixed(0)}%, ${(c*100).toFixed(0)}% complete, ${(S.yds/S.att).toFixed(1)} yards an attempt (${(S.air/S.cmp).toFixed(1)} in the air a catch, ${(S.sep/S.cmp).toFixed(1)} open), INT ${(S.int/S.att*100).toFixed(1)}%, broken up ${(S.pbu/S.att*100).toFixed(0)}% (${((S.lane||0)/S.att*100).toFixed(0)}% in the lane), missed ${(S.inc/S.att*100).toFixed(0)}%, sacks ${(S.sack/(S.att+S.sack+S.away)*100).toFixed(1)}%, run ${(S.ryd/S.run).toFixed(1)}, 20+ ${(S.big/S.plays*100).toFixed(0)}%, ${(S.time/S.plays).toFixed(1)} s a play, ${(S.plays/N).toFixed(1)} plays a drive`);
 if(process.argv[3])console.log('  ',Object.entries(by).map(([k,v])=>k+' '+(v[1]/v[0]).toFixed(1)).join(', '),'|',Object.entries(cov).map(([k,v])=>k+' '+(v[1]/v[0]).toFixed(1)).join(', '));
 if(p>last+.12)bad.push(`level ${D} is easier than the one before (${p.toFixed(2)} against ${last.toFixed(2)})`);last=p;
 if(c<.35||c>.9)bad.push(`completions ${c.toFixed(2)} at ${D}`);if(S.ryd/S.run<1.5||S.ryd/S.run>9)bad.push(`runs ${(S.ryd/S.run).toFixed(1)} at ${D}`)}
console.log(bad.length?'PROBLEMS: '+bad.join('; '):'drives ok',((Date.now()-T0)/1000).toFixed(1)+' s');process.exit(bad.length?1:0);
