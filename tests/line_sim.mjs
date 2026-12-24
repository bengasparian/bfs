// The line of scrimmage against real football. node tests/line_sim.mjs [plays]
// ESPN's pass block win rate counts a block as won if it holds for 2.5 seconds: single linemen win about 85 to 94 times in 100, a whole line together
// about 50 to 70. A passer who is given time sees the first free rusher near him after about 2.5 to 3.5 seconds.
import * as G from '../web3d/gridiron.js';
const N=+process.argv[2]||1500,rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296},bad=[];
for(const D of [0,.5,1]){const w={},at={2:0,3:0,4:0,5:0};let line=0,n=0,all4=0;const first=[],push=[];
 for(let i=0;i<N;i++){const r=rng(i*31+7),P=G.newPlay({yl:30,play:'curls',flip:r()<.5,def:'c3',D,rnd:r});G.snap(P);const got={};for(let k=0;k<60*5&&!P.res;k++){G.step(P,1/60,{x:0,y:0});for(const d of ['D1','D2','D3','D4'])if(!P[d].by&&got[d]==null)got[d]=P.t;if(k===150)push.push(P.yl-(P.D2.y+P.D3.y)/2)}
  n++;const T=['D1','D2','D3','D4'].map(d=>got[d]??9);['D1','D2','D3','D4'].forEach((d,j)=>{w[d]=(w[d]||0)+(T[j]>2.5)});line+=T.every(x=>x>2.5);for(const s in at)at[s]+=T.filter(x=>x<=+s).length/4;all4+=T.every(x=>x<=3.5);first.push(Math.min(...T))}
 first.sort((a,b)=>a-b);const pc=x=>(x/n*100).toFixed(0)+'%';console.log(`D ${D}: blocks that hold 2.5 s: against the ends ${pc(w.D1)} ${pc(w.D4)}, the tackles ${pc(w.D2)} ${pc(w.D3)}; the whole line ${pc(line)}. Rushers free by 2, 3, 4, 5 s: ${Object.values(at).map(pc).join(' ')}. All four free by 3.5 s ${pc(all4)}. First man through, median ${first[n>>1].toFixed(1)} s. Middle pushed back ${(push.reduce((a,b)=>a+b,0)/push.length).toFixed(1)} yards after 2.5 s`);
 const q=['D1','D2','D3','D4'].map(k=>w[k]/n);if(Math.min(...q)<.72||Math.max(...q)>.985)bad.push(`a lineman wins ${q.map(x=>x.toFixed(2))} at ${D}`);if(line/n<.42||line/n>.82)bad.push(`the line wins ${(line/n).toFixed(2)} at ${D}`);if(all4/n>.03)bad.push(`everybody gets through ${(all4/n).toFixed(2)} at ${D}`)}
// nobody stands waiting for a blocker who is busy with somebody else (both linebackers once did, on every power run)
for(const pl of G.PLAYS)for(const def of Object.keys(G.DEF))for(const flip of [false,true]){const P=G.newPlay({yl:30,play:pl.k,flip,def,D:.5,rnd:rng(5)});G.snap(P);for(let k=0;k<60*4&&!P.res;k++){const l=P.P.find(d=>d.by&&d.by.blk!==d);if(l){bad.push(`${l.k} is held by nobody on ${pl.k} against ${def}`);break}G.step(P,1/60,{x:0,y:1})}}
console.log(bad.length?'PROBLEMS: '+bad.join('; '):'line ok');process.exit(bad.length?1:0);
