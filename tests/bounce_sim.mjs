// The balls against what is measured on real ones. Every number here comes out of the games' own rules. node tests/bounce_sim.mjs
import * as T from '../web3d/trio.js';import * as P from '../web3d/pitch.js';import * as R from '../web3d/rink.js';import * as B from '../web3d/ballgame.js';
const rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};let bad=0;
const ok=(what,x,lo,hi,unit,why)=>{const g=x>=lo&&x<=hi;bad+=!g;console.log(g?'OK  ':'BAD ',what.padEnd(46),x.toFixed(2)+unit,`(real: ${lo} to ${hi}${unit}, ${why})`)};
const away=G=>{for(const p of G.P){p.x=40+p.i;p.z=40;p.vx=p.vz=0}};
// let go from a height: how high it comes back
function drop(G,b,step,low,h){let up=0,hit=false;for(let k=0;k<600;k++){away(G);const v=b.vy;step();if(v<-1&&b.vy>0)hit=true;if(hit){if(b.vy<=0)break;up=Math.max(up,b.y-low)}}return up}
{const man=()=>({n:'A',a:{fin:60,sho:60,def:60,spd:60}}),G=T.match({a:[man(),man(),man()],b:[man(),man(),man()],rnd:rng(1),D:.3,auto:1});G.mode='loose';G.b={x:0,y:1.92,z:6,vx:0,vy:0,vz:0};G.A=G.B=null;G.shot=null;
 ok('a basketball let go from 1.80 m comes back',drop(G,G.b,()=>T.step(G,1/240,null),.12),.96,1.16,' m','FIBA ball test')}
{const G=P.match({D:.5,rnd:rng(1)});for(let k=0;k<600&&G.phase!=='live';k++)P.step(G,1/60,null);const b=G.ball;Object.assign(b,{x:6,y:2.11,z:0,vx:0,vy:0,vz:0,by:null,to:null,shot:null,held:null});
 ok('a soccer ball let go from 2.00 m comes back',drop(G,b,()=>P.step(G,1/240,null),.11),.55,1.0,' m','FIFA pitch test');
 Object.assign(b,{x:0,y:.11,z:0,vx:0,vy:0,vz:6,by:null,to:null,shot:null,held:null});let v0=6;for(let k=0;k<240;k++){away(G);P.step(G,1/240,null)}ok('a rolling soccer ball slows by, each second',v0-Math.hypot(b.vx,b.vz),.5,1.6,' m/s','short grass')}
{const G=R.match({D:.5,rnd:rng(1)});for(let k=0;k<900&&G.phase!=='live';k++)R.step(G,1/60,null);const b=G.puck;Object.assign(b,{x:0,y:0,z:-8,vx:0,vy:0,vz:8,by:null,to:null,shot:null});for(let k=0;k<240;k++){away(G);R.step(G,1/240,null)}ok('a sliding puck slows by, each second',8-Math.hypot(b.vx,b.vz),.4,1.5,' m/s','ice friction .05 to .15')}
{ok('a baseball hit 103 mph at 28 degrees carries',B.carry(103,28,0),385,425,' ft','tracked home runs');const v=95*.44704;let u=v,x=0;while(x<16.8){u-=B.KD*u*u*.001;x+=u*.001}ok('a 95 mph fastball loses on its way',95-u/.44704,6,10,' mph','tracked pitches')}
console.log(bad?'PROBLEMS '+bad:'every ball behaves like a real one');process.exit(bad?1:0);
