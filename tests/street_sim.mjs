// thousands of one-on-one games with bots of different skill: is it winnable, does it get harder, does one trick beat it?
import * as S from '../web3d/street.js';
let sd=7;const rnd=()=>{sd=(sd*1664525+1013904223)%4294967296;return sd/4294967296},gs=()=>Math.sqrt(-2*Math.log(rnd()+1e-9))*Math.cos(6.283*rnd());
const hyp=Math.hypot;
// a player: err = how exactly he lets go, rt = how fast he reacts, plan = what he does with the ball
function play(opp,b,D){const G=S.match({opp,D,rnd});let n=0,st={},why={};const dt=1/60;
 while(!G.over&&n<120){n++;let sh=null,m=.35,dir=rnd()<.5?-1:1,made=0,see=[];const cut=G.turn;st={};
  for(let k=0;k<60*20&&!G.res;k++){const A=G.A,B=G.B;let ix=0,iy=0;
   if(G.turn===0){if(G.shot){if(sh==null){sh=.9+gs()*b.err+(G.shot.kind==='layup'?0:0)}const v=G.shot.t/G.shot.need*.9;if(!G.shot.done&&v>=sh)S.release(G,sh);if(G.shot.done&&G.shot.t>1)S.settle(G)}
    else{const c=S.cover(A,B,false),r=hyp(A.x,A.z);m-=dt;
     if(b.plan==='chuck'){if(G.t>.3)S.shoot(G,A,B)}
     else if(b.plan==='drive'){ix=dir*.55;iy=.8;if(r<2.6)S.shoot(G,A,B)}
     else{if(m<=0){m=b.rt*1.6+rnd()*.35;const k=rnd();if(b.plan==='spin')S.spin(G,A,B,dir=-G.hand,0);else if(b.plan==='hesi')S.hesi(G,A,B,0);else if(b.plan==='cross'||k<.55){dir=B.vx>0.3?-1:B.vx<-.3?1:-dir;S.crossOver(G,A,B,dir,0)}else if(k<.7)S.stepBack(G,A);else if(k<.8)S.spin(G,A,B,-G.hand,0);else if(k<.88)S.hesi(G,A,B,0);else S.fake(G,A,B)}
      const past=((B.x-A.x)*-A.x+(B.z-A.z)*-A.z)/r<.2;ix=past?-A.x/r:dir*.7;iy=past?A.z/r:.75;
      if(r<2.6||(r<8.6&&c<.25&&G.t>.5)||G.clock<1)S.shoot(G,A,B)}}}
   else{see.push({x:A.x,z:A.z,load:G.ai.load>0&&(!G.ai.feint||rnd()<.02),shot:!!G.shot,t:G.t});const h=see.filter(q=>q.t<=G.t-b.rt).pop()||see[0],r=hyp(h.x,h.z)||1,g=1.15,tx=h.x-h.x/r*g,tz=h.z-h.z/r*g,l=hyp(tx-B.x,tz-B.z);if(l>.06){ix=(tx-B.x)/l*Math.min(1,l*3);iy=-(tz-B.z)/l*Math.min(1,l*3)}
    if(h.shot&&B.air<0&&!G.shot?.cj2&&G.shot){G.shot.cj2=1;S.jump(B)}if(h.load&&b.steal&&!st.tried){st.tried=1;S.reach(G)}
    if(G.shot&&G.shot.done&&G.shot.t>1.1)S.settle(G)}
   S.step(G,dt,{x:ix,y:iy})}
  if(!G.res)G.res='stuck';const w=cut+G.res;why[w]=(why[w]||0)+1;if(G.over)break;S.next(G)}
 return {win:G.s[0]>G.s[1],s:G.s,n,why}}
const B={beginner:{err:.075,rt:.42,plan:'mix'},decent:{err:.045,rt:.30,plan:'mix'},good:{err:.028,rt:.24,plan:'mix',steal:1},chucker:{err:.03,rt:.3,plan:'chuck'},'drive only':{err:.03,rt:.3,plan:'drive'},'cross only':{err:.03,rt:.3,plan:'cross'},'spin only':{err:.03,rt:.3,plan:'spin'},'hesi only':{err:.03,rt:.3,plan:'hesi'}};
// the season: how often each kind of player beats a weak, a middling and a strong club at every level (node tests/street_sim.mjs season)
if(process.argv[2]==='season'){for(const k of ['beginner','decent','good'])for(const lv of [0,.25,.5,.75,1])console.log(k.padEnd(9),'level',lv*4+1,[.08,.36,.62,.92].map(r=>{let w=0;for(let i=0;i<60;i++)w+=play({n:'x',num:1,...S.clubMan(r)},B[k],Math.max(0,lv+(r-.5)*.34)).win;return String(Math.round(w/.6)).padStart(3)+'%'}).join(' '));process.exit()}
const N=+(process.argv[2]||150),DD=+(process.env.D||.3);let bad=0;
for(const k in B){if(process.argv[4]&&!k.startsWith(process.argv[4]))continue;const row=S.OPP.map(o=>{let w=0,why={},a=0,b=0,n=0;for(let i=0;i<N;i++){const r=play(o,B[k],DD);w+=r.win;a+=r.s[0];b+=r.s[1];n+=r.n;for(const q in r.why)why[q]=(why[q]||0)+r.why[q]}if(why['0stuck']||why['1stuck'])bad++;return {w:w/N,why,a:a/N,b:b/N,n:n/N}});
 console.log(k.padEnd(11),row.map(r=>{const W=r.why,s=t=>Object.keys(W).filter(k=>k[0]===t).reduce((a,k)=>a+W[k],0)||1;return `${String(Math.round(r.w*100)).padStart(3)}% ${(100*(W['0made']||0)/s('0')).toFixed(0)}/${(100*(W['1made']||0)/s('1')).toFixed(0)}`}).join(' | '));if(process.argv[3])console.log(JSON.stringify(row[+process.argv[3]].why))}
if(bad)console.log('STUCK possessions',bad);
