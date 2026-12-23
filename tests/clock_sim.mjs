// The same match on five different screens (30, 60, 120 and 144 pictures a second, and one that stutters) must end exactly the same way, and what
// is drawn between two steps must never leak into the match: node tests/clock_sim.mjs
import {clock} from '../web3d/clock.js';
import * as RINK from '../web3d/rink.js';import * as PITCH from '../web3d/pitch.js';import * as RING from '../web3d/ring.js';
let bad=0;const ok=(c,t)=>{console.log((c?'OK   ':'BAD  ')+t);if(!c)bad++};
const rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
const SCREENS={'30 a second':()=>1/30,'60 a second':()=>1/60,'120 a second':()=>1/120,'144 a second':()=>1/144,'one that stutters':(r=>()=>.004+r()*.05)(rng(9))};
const GAMES={
 hockey:{start:r=>RINK.match({D:2,rnd:r}),step:RINK.step,bodies:G=>[...G.P,...G.g,G.puck],score:G=>G.g?JSON.stringify(G.sc||G.score||''):''},
 soccer:{start:r=>PITCH.match({D:2,rnd:r}),step:PITCH.step,bodies:G=>[...G.P,...G.g,G.ball],score:G=>JSON.stringify(G.sc||G.score||'')},
 boxing:{start:r=>RING.bout({D:2,rnd:r}),step:RING.step,bodies:G=>G.F,score:G=>JSON.stringify(G.F.map(f=>[f.hp,f.sta]))}};
// (a body that jumps further than 1.18 m in one step was put somewhere else and is not glided: clock.js)
const N=60*75;   // seventy-five seconds
for(const [n,g] of Object.entries(GAMES)){const out={};let moved=0;
 for(const [s,dt] of Object.entries(SCREENS)){const G=g.start(rng(4242)),K=clock();let k=0;
  while(k<N){K.run(dt(),h=>{if(k>=N)return;g.step(G,h,{x:Math.sin(k*.031),z:Math.cos(k*.017)});k++},()=>g.bodies(G));const at=g.bodies(G).filter(Boolean).map(b=>[b.x,b.y,b.z]);K.show();g.bodies(G).filter(Boolean).forEach((b,i)=>{moved=Math.max(moved,Math.abs(b.x-at[i][0]))});K.hide();
   if(!g.bodies(G).filter(Boolean).every((b,i)=>b.x===at[i][0]&&b.y===at[i][1]&&b.z===at[i][2])){ok(false,`${n}: drawing moved somebody for real`);k=N}}
  out[s]=JSON.stringify(g.bodies(G).filter(Boolean).map(b=>[b.x,b.y,b.z,b.vx,b.vz]))+g.score(G)}
 const v=new Set(Object.values(out));ok(v.size===1,`${n}: ${Object.keys(out).length} screens, ${v.size} result${v.size>1?'s: '+Object.keys(out).map(k=>k+' '+out[k].length+out[k].slice(0,60)).join(' | '):''}`);ok(moved>.0005&&moved<1.19,`${n}: drawn between the steps (up to ${(moved*100).toFixed(1)} cm)`)}
// a fallen man is carried by his own body's physics, which writes his place while the picture is drawn: that place must stand (he used to slide back)
{const K=clock(),b={x:0,y:0,z:0,vx:3};for(let i=0;i<30;i++){K.run(1/100,h=>{b.x+=b.vx*h},()=>[b]);K.show();K.hide()}
 const x0=b.x;K.run(1/100,h=>{b.x+=b.vx*h},()=>[b]);K.show();b.x=x0+.4;K.hide();ok(b.x===x0+.4,'moved while drawn: he stays where his fall put him');
 K.run(1/100,h=>{b.z+=.01},()=>[b]);const z=b.z;K.show();b.x+=.2;K.hide();ok(b.z===z,'and what was only glided goes back to its real place')}
process.exit(bad?1:0);
