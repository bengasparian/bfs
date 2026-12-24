// The rules and physics of BFS Baseball (no graphics here, so whole seasons can be played out in a test: tests/ball_sim.mjs).
// A batted ball flies with drag and backspin lift fitted to real carry, bounces and rolls; nine fielders run it down at real
// speeds, throw at real speeds, and runners go when they can beat the throw. Nothing about a play is decided by a dice roll:
// the same ball off the bat with the same runners always ends the same way.
export const FT=.3048,G=9.81,KD=.0052,KL=.0012,BR=.037,MOUND=-18.44,ZONE={w:.43,lo:.5,hi:1.07};
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t;
// the fence: 330 ft down the lines, 375 in the gaps, 400 to dead centre (phi = spray angle, 0 = centre, -45 = the left-field line)
export const fence=phi=>(400-70*Math.pow(Math.min(1,Math.abs(phi)/45),1.3))*FT;
// a: [sideways, downward] pull in m/s² on top of gravity; k: share of the pitcher's top speed
export const PITCH={FB:{n:'Fastball',k:1,brk:[0,0]},CH:{n:'Changeup',k:.86,brk:[.6,-2]},CB:{n:'Curveball',k:.8,brk:[1.2,-6.5]},SL:{n:'Slider',k:.89,brk:[-4.2,-2.6]},CT:{n:'Cutter',k:.95,brk:[-2.6,-.8]},SI:{n:'Sinker',k:.97,brk:[1.8,-3.2]}};
export const BASE=[[0,0],[19.4,-19.4],[0,-38.8],[-19.4,-19.4]],LEG=27.43;
export const POS=['P','C','1B','2B','3B','SS','LF','CF','RF'];
const SPOT={P:[0,-17.2],C:[0,1.6],'1B':[17.6,-25.5],'2B':[9.6,-39.5],'3B':[-17.6,-24.5],SS:[-9.8,-38.8],LF:[-37,-79],CF:[0,-97],RF:[37,-79]};
export const spots=(o={})=>{const s={};for(const k of POS)s[k]=SPOT[k].slice();if(o.dp){s['2B']=[5.5,-36];s.SS=[-6.5,-35.5]}if(o.bunt){for(const k of ['1B','3B'])s[k]=[s[k][0]*.86,s[k][1]*.78]}else if(o.in3){for(const k of ['1B','2B','3B','SS'])s[k]=[s[k][0]*.86,s[k][1]*.78]}return s};
// what a rating does. 0-99, 50 is an average big leaguer
export const runSpeed=s=>6.7+s*.021,glove=g=>({react:.42-g*.0022,v:6.6+g*.017,reach:.75+g*.004,arm:33+g*.09});

// ---------------------------------------------------------------- the flight
function accel(v,h){const s=Math.hypot(v[0],v[1],v[2]),hz=Math.hypot(v[0],v[2])||1;let lx=-v[0]/hz*v[1],ly=hz,lz=-v[2]/hz*v[1];const l=Math.hypot(lx,ly,lz)||1,k=KL*s*s/l,d=1-KD*s*h;v[0]=v[0]*d+lx*k*h;v[1]=v[1]*d+ly*k*h-G*h;v[2]=v[2]*d+lz*k*h}
export const launch=(ev,la,phi)=>{const v=ev*.44704,a=phi*Math.PI/180,l=la*Math.PI/180;return [Math.sin(a)*Math.cos(l)*v,Math.sin(l)*v,-Math.cos(a)*Math.cos(l)*v]};
// the distance Statcast would report: where the flight would come down on open ground
export function carry(ev,la,phi,from=[.1,.9,-.2]){const p=from.slice(),v=launch(ev,la,phi);for(let i=0;i<4000&&p[1]>0;i++){accel(v,.005);p[0]+=v[0]*.005;p[1]+=v[1]*.005;p[2]+=v[2]*.005}return Math.hypot(p[0],p[2])/FT}
// the whole path, 50 points a second: {P:[[x,y,z],...], land: seconds to the first bounce, hr, wall, foul}
export const DT=.02;
export function flight(ev,la,phi,from=[.1,.9,-.2]){const p=from.slice(),v=launch(ev,la,phi),P=[p.slice()];let land=null,hr=false,wall=null,rule=false,foul=null,out=false;
 for(let i=1;i<600;i++){for(let k=0;k<4;k++){const h=DT/4,ground=land!=null&&p[1]<=BR+.004&&Math.abs(v[1])<.7;
   if(ground){const s=Math.hypot(v[0],v[2]),d=Math.max(0,s-3.4*h-s*.16*h)/(s||1);v[0]*=d;v[2]*=d;v[1]=0;p[1]=BR}else accel(v,h);
   p[0]+=v[0]*h;p[1]+=v[1]*h;p[2]+=v[2]*h;const r=Math.hypot(p[0],p[2]),a=Math.atan2(p[0],-p[2])*180/Math.PI;
   if(!hr&&!out&&Math.abs(a)<=45.2&&r>=fence(a)){if(p[1]>2.44){if(land==null)hr=true;else rule=out=true}else{if(wall==null)wall=i*DT;v[0]*=-.32;v[2]*=-.32;const q=(fence(a)-.12)/r;p[0]*=q;p[2]*=q}}
   if(Math.abs(a)>45.2&&(r>Math.max(19,36-Math.max(0,p[2])*.4)||p[2]>17)&&p[1]<4&&!out)v[0]*=-.2,v[2]*=-.2;       // the seats in foul ground
   if(p[1]<BR){if(land==null){land=i*DT;foul=Math.abs(a)>45}else if(foul===false&&r<27.4&&Math.abs(a)>45&&!P._f)foul=true;p[1]=BR;v[1]*=-.36;v[0]*=.74;v[2]*=.74}
   if(foul===false&&r>=27.4)P._f=1}
  P.push(p.slice());if((hr||out)&&i*DT>(land??0)+.2&&p[1]<6&&Math.hypot(p[0],p[2])>fence(0)+14)break;if(land!=null&&Math.hypot(v[0],v[2])<.15&&p[1]<=BR+.01)break;if(hr&&p[1]<1)break}
 if(foul==null)foul=Math.abs(Math.atan2(P[P.length-1][0],-P[P.length-1][2])*180/Math.PI)>45;
 if(hr)foul=Math.abs(phi)>45;return {P,land,hr:hr&&!foul,wall,rule,foul}}
const at=(F,t)=>{const x=clamp(t/DT,0,F.P.length-1),i=Math.floor(x),u=x-i,a=F.P[i],b=F.P[Math.min(i+1,F.P.length-1)];return [lerp(a[0],b[0],u),lerp(a[1],b[1],u),lerp(a[2],b[2],u)]};
export const ballAt=at;

// ---------------------------------------------------------------- the play: who gets it, where the throw goes, who is out
// runners: [batter, on first, on second, on third] each null or {spd}; D: {pos: glove rating}; o: {outs, dare: 0 careful, 1 normal, 2 bold}
// While it is on, somebody can change his mind, and the same rules work it out again from there: o.to: the base the ball is thrown to, o.sent: {k: base}
// where a runner has been told to go, o.now: the time it was said, o.prev: the throws already made, o.hook: {k: seconds} a slide away from the tag,
// o.boost: {pos, r}: a man who has thrown himself at it reaches r metres further
// Returns {out:[...], runs, bases:[who], plan} where runner k ends at end[k] (1..3, 4 = scored, 0 = out) and everything has its time.
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function play(F,run,D,o={}){const outs=o.outs||0,S=spots({dp:run[1]&&outs<2&&!o.bunt,in3:o.in3,bunt:o.bunt}),M=o.dare==null?.2:[.5,.2,-.1][o.dare];
 const R=[0,1,2,3].map(k=>run[k]&&{k,spd:runSpeed(run[k].spd),segs:[],at:k,out:null,home:null});const res={outs:0,runs:0,end:[null,null,null,null],kind:'',ev:[],throws:[],fielder:null,tf:null,F,who:R};
 const go=(r,to,t0,q=1)=>{const d=r.at===0?LEG:LEG-(r.lead||0);const T=d/r.spd*q+(r.segs.length?0:.12);const t1=t0+T;r.segs.push({a:r.at,b:to,t0,t1});r.at=to;r.lead=0;if(to===4)r.home=t1;r.t=t1;return t1};
 const walk=n=>{let t;for(const r of [R[3],R[2],R[1],R[0]])if(r){t=.35;const to=Math.min(4,r.k+n);while(r.at<to){const b=r.at+1,T=LEG/(r.spd*(F.hr?.62:.85));r.segs.push({a:r.at,b,t0:t,t1:t+T});t+=T;r.at=b}if(to===4){r.home=t;res.runs++}res.end[r.k]=to}
  res.kind=F.hr?'HR':'2B';res.rule=F.rule;res.dur=F.hr?Math.max(F.P.length*DT+.6,5.4):F.P.length*DT+1.4;return res};
 if(F.hr)return walk(4);
 // the first fielder who can get to it. The catcher leaves the plate only for soft ones in front of it
 let best=null;for(const pos of POS){const g=glove(D[pos]??50),s=S[pos],n=F.P.length;const re=g.react+(pos==='P'?.26:0)+(/F$/.test(pos)?.12:T_.ir);
  for(let i=Math.round(re/DT);i<=n+220;i++){const t=i*DT;if(best&&t>=(best.t0??best.t))break;const p=F.P[Math.min(i,n-1)],h=p[1],air=F.land==null||t<=F.land;if(h>(/F$/.test(pos)?2.75:2.5))continue;const d=dist(s,[p[0],p[2]]);
   const top=g.v*(/F$/.test(pos)?T_.ov:T_.iv);if(pos==='C'&&d>9)continue;const bo=o.boost&&o.boost.pos===pos?o.boost.r:0;const need=Math.max(0,d-g.reach-bo-(air&&h<1?.35:.15));const run_=t-re;if(run_<=0)continue;const can=run_<.5?top*run_*run_:top*(run_-.25);if(can>=need){best={pos,t,p,air,slow:need>can-.55&&d>3||bo>0,d,t0:t};best.dive=bo>0||d-can>.85&&d>3;
     // a ball on the ground that he can only just touch now, but that comes to him in the next moment, he waits for on his feet
     if(!air&&best.dive&&!bo)for(let j=i+1;j<=i+14&&j*DT<=n*DT;j++){const q=F.P[Math.min(j,n-1)],e=dist(s,[q[0],q[2]]),r2=j*DT-re,c2=r2<.5?top*r2*r2:top*(r2-.25);if(e-c2<=.80&&q[1]<1.6){best.t=j*DT;best.p=q;best.d=e;best.dive=false;break}}
     break}}}
 if(F.rule&&!(best&&best.air))return walk(2);                                                          // it bounced over the fence: two bases for everyone
 if(!best){const p=F.P[F.P.length-1];best={pos:'CF',t:F.P.length*DT+2,p,air:false,d:20}}
 const f=best;res.fielder=f.pos;res.tf=f.t;res.dive=f.dive;res.spot=[f.p[0],f.p[2]];res.catch=f.air;const g=glove(D[f.pos]??50),of=/F$/.test(f.pos)||Math.hypot(...res.spot)>46;const tr=(of?T_.ot:f.slow?1.25:.78)-(f.t-(f.t0??f.t));
 const here=res.spot,thr=b=>f.t+tr+dist(here,BASE[b%4])/g.arm*(1+dist(here,BASE[b%4])*.0021)+(dist(here,BASE[b%4])>62?.55:0);   // a long throw goes through the cutoff man
 for(const r of R)if(r&&r.k)r.lead=3.4;
 if(F.foul&&!f.air){res.kind='FOUL';for(const r of R)if(r)res.end[r.k]=r.k;res.dur=Math.min(1.8,F.P.length*DT);res.fielder=null;return res}
 if(f.air){                                                                                             // caught
  res.outs=1;res.end[0]=0;R[0].out=f.t;R[0].segs.push({a:0,b:1,t0:.45,t1:.45+LEG/R[0].spd});{let top=0;for(let i=0;i<F.P.length&&i*DT<f.t;i++)top=Math.max(top,F.P[i][1]);res.kind=top<4.5?'LINE':Math.hypot(...here)<48?'POP':'FLY'}if(F.foul)res.kind='FOULOUT';
  let threw=false;for(const b of [3,2,1]){const r=R[b];if(!r)continue;res.end[b]=b;if(outs+1>=3)continue;
   if(b>1&&!R[b+1]||b===3||res.end[b+1]===4||res.end[b+1]===b+2){r.lead=0;const t0=f.t+.12,T=LEG/r.spd,arr=t0+T,th=thr(b+1);
    if((b===3||!R[b+1]||res.end[b+1]!==b+1)&&b>1&&arr<th-M&&here[1]<-40){go(r,b+1,t0);res.end[b]=b+1;if(b===3){res.runs++;res.sac=true}if(!threw){threw=true;res.throws.push({t0:f.t+tr,t1:th,from:here,to:b+1})}}}}
  res.dur=Math.max(f.t+1.1,...R.filter(Boolean).flatMap(r=>r.segs.filter(()=>r.k).map(s=>s.t1+.4)));return res}
 // on the ground (or it dropped): everyone who is forced runs
 const forced=[true,true,!!R[1],!!(R[1]&&R[2])];const start=F.land!=null&&F.land>1.6?Math.max(.45,F.land-1.5):.3;   // on a ball in the air they wait to see it drop
 for(const b of [3,2,1])if(R[b]&&(start>.35)){R[b].lead=Math.min(LEG*.45,3.4+R[b].spd*.8)}
 const next={};for(const r of R)if(r&&forced[r.k])next[r.k]=r.k===0?.7+LEG/r.spd:start+.12+(LEG-(r.lead||0))/r.spd;
 if(!of){                                                                                               // an infielder has it
  const F_=[3,2,1,0].filter(k=>R[k]&&forced[k]).map(k=>({k,b:k+1,arr:next[k],th:f.pos==='1B'&&k===0&&dist(here,BASE[1])/6.5<dist(here,BASE[1])/g.arm+tr?f.t+dist(here,BASE[1])/6.8:thr(k+1)}));
  const can=F_.filter(x=>x.th<x.arr-.02);let done=[];
  if(can.length||o.to&&F_.some(x=>x.b===o.to)){let first;if(o.to&&F_.some(x=>x.b===o.to))first=F_.find(x=>x.b===o.to);else if(outs===2)first=can.reduce((a,b)=>b.arr-b.th>a.arr-a.th?b:a);
   else{first=can.find(x=>x.k!==0&&(()=>{const rel=x.th+.72+dist(BASE[x.b%4],BASE[1])/32;return rel<next[0]})())||(can.find(x=>x.b===4))||can.find(x=>x.k===0)||can[0]}
   const late=first.th>=first.arr-.02;if(!late)done.push(first.k);res.throws.push({t0:f.t+tr*.9,t1:first.th,from:here,to:first.b,walk:f.pos==='1B'&&first.k===0});
   if(first.k!==0&&outs<2&&!late){const t1=first.th+.72+dist(BASE[first.b%4],BASE[1])/32;if(t1<next[0]){done.push(0);res.throws.push({t0:first.th+.55,t1,from:BASE[first.b%4],to:1});res.dp=true}}}
  const nOut=done.length,over=outs+nOut>=3;
  for(const k of [3,2,1,0]){const r=R[k];if(!r)continue;const isOut=done.includes(k);
   if(isOut){r.out=res.throws.find(x=>x.to===k+1||x.to===4&&k===3).t1;go(r,k+1,k?start:.7);res.end[k]=0;continue}
   if(forced[k]){go(r,k+1,k?start:.7);res.end[k]=k+1;if(k===3&&!over)res.runs++;continue}
   // not forced: he goes only when it's clearly there (the throw is on its way to first, or the ball is through to the right side)
   const free=k===3||(!R[k+1]||res.end[k+1]===k+2);const arr=start+.12+(LEG-(r.lead||0))/r.spd;const busy=res.throws.length?res.throws[res.throws.length-1].t1:f.t;
   if(free&&k===2&&(here[0]>-3||arr<thr(3)-M)||free&&k===3&&outs<2&&arr<thr(4)-Math.max(.05,M)||k===3&&outs===2&&!nOut||k===3&&outs<2&&nOut&&(here[1]<-31||arr<busy+.2)&&!o.in3){go(r,k+1,start);res.end[k]=k+1;if(k===3&&!over)res.runs++}else res.end[k]=k}
  res.outs=nOut;res.kind=nOut?(res.dp?'DP':done[0]===0?'GO':'FC'):'1B';if(over)res.runs=0;if(!nOut)res.inf=true;
  res.dur=Math.max(f.t+1,...res.throws.map(x=>x.t1+.7),...R.filter(Boolean).flatMap(r=>r.segs.slice(-1).map(s=>Math.min(s.t1,f.t+3.4)+.4)));return res}
 // through to the outfield: lead runners first, each takes a base when he can beat the throw to it
 let limit=5;for(const k of [3,2,1,0]){const r=R[k];if(!r)continue;let t=k?start:.7;t=go(r,k+1,t);
  while(r.at<4&&r.at+1<limit){const b=r.at+1,told=o.sent&&o.sent[k];if(told!=null&&r.at>=told)break;const nat=t+LEG/r.spd<thr(b)-M,early=told!=null&&!nat&&o.now!=null&&o.now<t-.35;if(told!=null&&!nat&&o.now!=null&&t<o.now)t=o.now+.15;const arr=t+LEG/r.spd,lead=R.slice(k+1).some(x=>x&&res.end[x.k]===b);if(lead)break;const cut=told!=null||arr<thr(b)-M;if(!cut)break;t=go(r,b,t,early?.945:1)}/* told in time he takes the bag on the run, in a wide turn */
  res.end[k]=r.at;if(r.at===4)res.runs++;else limit=r.at}
 // the throw goes ahead of the runner who tried last; a bold runner can be thrown out
 const last=R.filter(Boolean).map(r=>({r,s:r.segs[r.segs.length-1]})).sort((a,b)=>b.s.t1-a.s.t1);const risky=last.filter(x=>x.s.t1>f.t).sort((a,b)=>(thr(a.s.b)-a.s.t1)-(thr(b.s.b)-b.s.t1))[0];
 const P0_=(o.prev||[]).filter(x=>x.t0<=(o.now??-1)),pl=P0_[P0_.length-1];   // it has already been thrown somewhere: from there it is a relay
 if(risky&&(o.to==null||o.to===risky.s.b)){const b=risky.s.b,relay=pl&&pl.to!==b,th=relay?Math.max(pl.t1+.55,(o.now||0)+.35)+dist(BASE[pl.to%4],BASE[b%4])/31:pl?pl.t1:thr(b),hk=o.hook&&o.hook[risky.r.k]||0;if(P0_.length)res.throws.push(...P0_);if(!pl||relay)res.throws.push(relay?{t0:Math.max(pl.t1+.5,(o.now||0)+.3),t1:th,from:BASE[pl.to%4],to:b}:{t0:f.t+tr,t1:Math.max(th,f.t+tr+.2),from:here,to:b});risky.r.tag=th-risky.s.t1;
  if(th<risky.s.t1-.03-hk){risky.r.out=risky.s.t1;res.end[risky.r.k]=0;res.outs=1;if(b===4)res.runs--;res.thrown=b;if(outs+1>=3){for(const r of R)if(r&&r!==risky.r&&r.home&&r.home>risky.s.t1){res.runs--}}}}
 else if(P0_.length)res.throws.push(...P0_);else res.throws.push({t0:f.t+tr,t1:thr(o.to||2),from:here,to:o.to||2});
 const bb=res.end[0]||(risky&&risky.r.k===0?R[0].at-1:1);res.kind=['','1B','2B','3B','HR'][clamp(bb,1,4)];if(res.kind==='HR')res.inside=true;
 res.dur=Math.max(...res.throws.map(x=>x.t1+.5),...R.filter(Boolean).flatMap(r=>r.segs.map(s=>s.t1+.4)));return res}

// ---------------------------------------------------------------- the count, the bases, the innings
export const newGame=(inn=9)=>({inn:1,half:0,len:inn,outs:0,b:0,s:0,on:[null,null,null],score:[0,0],hits:[0,0],line:[[0],[0]],up:[0,0],pc:[0,0],arm:[0,0],over:false,box:[{},{}],log:[]});
export const side=g=>g.half;                       // who is batting: 0 the visitors, 1 the home team
const stat=(g,t,i,k,n=1)=>{const b=g.box[t],x=b[i]||(b[i]={ab:0,h:0,hr:0,rbi:0,bb:0,k:0,r:0});x[k]+=n};
const score=(g,n,who=[])=>{const t=g.half;g.score[t]+=n;g.line[t][g.inn-1]=(g.line[t][g.inn-1]||0)+n;for(const i of who)stat(g,t,i,'r');if(g.half===1&&g.inn>=g.len&&g.score[1]>g.score[0]){g.over=true;g.walkoff=true}};
const nextBatter=g=>{g.up[g.half]=(g.up[g.half]+1)%9;g.b=g.s=0};
export function endHalf(g){g.outs=g.b=g.s=0;g.on=[null,null,null];if(g.half===0){if(g.inn>=g.len&&g.score[1]>g.score[0]){g.over=true;return}g.half=1;g.line[1][g.inn-1]=g.line[1][g.inn-1]||0;if(g.inn>g.len)g.on[1]=(g.up[1]+8)%9}
 else{if(g.inn>=g.len&&g.score[0]!==g.score[1]){g.over=true;return}g.half=0;g.inn++;g.line[0][g.inn-1]=0;if(g.inn>g.len)g.on[1]=(g.up[0]+8)%9}}   // extra innings start with a runner on second, as in the majors
// a pitch nobody put in play: 'ball','strike','foul','hbp'. Returns what it led to: '', 'walk','k'
export function pitched(g,what){const t=g.half,i=g.up[t];g.pc[1-t]++;
 if(what==='foul'){if(g.s<2)g.s++;return ''}
 if(what==='strike'){g.s++;if(g.s<3)return '';stat(g,t,i,'ab');stat(g,t,i,'k');g.outs++;nextBatter(g);return 'k'}
 if(what==='ball'){g.b++;if(g.b<4)return ''}
 stat(g,t,i,'bb');let r=0,who=[];if(g.on[0]!=null){if(g.on[1]!=null){if(g.on[2]!=null){r=1;who=[g.on[2]]}g.on[2]=g.on[1]}g.on[1]=g.on[0]}g.on[0]=i;if(r){stat(g,t,i,'rbi');score(g,1,who)}nextBatter(g);return 'walk'}
// a ball in play, with play()'s result
export function inPlay(g,res){const t=g.half,i=g.up[t];g.pc[1-t]++;if(res.kind==='FOUL'){if(g.s<2)g.s++;return}
 const was=[i,...g.on],on=[null,null,null],who=[];for(let k=0;k<4;k++){const e=res.end[k];if(was[k]==null||e==null)continue;if(e===4)who.push(was[k]);else if(e>0)on[e-1]=was[k]}
 const hit=/^(1B|2B|3B|HR)$/.test(res.kind);if(!res.sac)stat(g,t,i,'ab');if(hit){stat(g,t,i,'h');g.hits[t]++}if(res.kind==='HR')stat(g,t,i,'hr');
 let r=res.runs;const need=g.half===1&&g.inn>=g.len?g.score[0]-g.score[1]+1:99;if(r>=need&&res.kind!=='HR')r=need;           // a walk-off hit ends it when the winning run scores
 if(r&&!res.dp)stat(g,t,i,'rbi',r);g.on=on;g.outs+=res.outs;const over3=g.outs>=3;if(r)score(g,r,who.slice(0,r));nextBatter(g);if(over3&&!g.over)g.done3=true}

// ---------------------------------------------------------------- contact: what the bat does to the ball
// e: seconds late (+) or early (-); dy: how far under the ball the barrel was (+ lifts it), in units of a comfortable miss; dx sideways.
// h: {con, pow}; mode: 'con' a shorter, safer swing, 'pow' a bigger one. Returns null for a miss, else {ev, la, phi, sq}
export function contact(e,dx,dy,h,mode='',ease_=0){const con=h.con/99,pow=h.pow/99,W=(.074+con*.05+ease_*.03)*(mode==='con'?1.18:mode==='pow'?.82:1),RCH=(.82+con*.36+ease_*.25)*(mode==='con'?1.12:mode==='pow'?.88:1);
 if(mode==='bunt'){/* the bat held out in front of it: easy to touch, hard to lay down. Under the ball it pops up, over it it dies on the grass */const r=Math.hypot(dx*.75,dy*.8);if(r>1.05)return null;const sq=clamp(1-r*.8,0,1),off=Math.abs(dy)>.62||Math.abs(dx)>.9;return off?{bunt:1,foul:true,ev:52,la:dy>0?50:-20,phi:(dx>=0?1:-1)*(dy>0?130:62),sq}:{bunt:1,ev:+(27+20*Math.abs(dy)+(1-con)*8).toFixed(1),la:Math.round(clamp(-22+dy*58,-55,60)),phi:Math.round(clamp(ease_.dir!=null?ease_.dir*36+dx*9:dx*30,-44,44)),sq}}
 const reach=Math.hypot(dx,dy*.8);if(Math.abs(e)>W||reach>RCH)return null;const sq=clamp(1-Math.pow(reach/RCH,1.7)*.62-Math.pow(Math.abs(e)/W,1.7)*.42,0,1);
 if(reach>RCH*T_.fr&&Math.abs(dy)*.8>reach*.4||Math.abs(e)>W*T_.fe)return {foul:true,ev:Math.round(62+sq*20),la:dy>0?Math.round(62+22*sq):Math.round(-12-20*sq),phi:(e>0?1:-1)*(dy>0?150:58),sq};
 const top=T_.t+pow*18+(mode==='pow'?4:mode==='con'?-7:0),ev=Math.round((top-T_.p*Math.pow(1-sq,T_.q))*10)/10,la=Math.round(clamp((mode==='pow'?17:mode==='con'?9:13)+dy*T_.l,-65,82)),phi=Math.round((e/W*56+dx*7)*10)/10;return {ev,la,phi,sq}}

// ---------------------------------------------------------------- the computer at the plate
// fitted so that thousands of simulated games match the majors' rates (tests/ball_sim.mjs)
export const T_={z:0.659,c:0.316,e:0.13,y:1.198,b:0.096,p:39,fr:0.489,fe:0.965,t:97.5,l:57.352,ir:0.04,ov:0.91,iv:0.874,ot:1.162,q:0.773,s2:0.178};
// Every hitter has a hot side of the zone and sits on a speed. He sees the pitch late: fooled by a change of speed, by movement and
// by the edges; a pitch he has just seen, over the middle, gets hit hard. rnd is the noise in his timing (a real hitter isn't a machine).
export function cpuSwing(p,h,g,mem,rnd=Math.random){const n=()=>(rnd()+rnd()+rnd()-1.5)*1.15,con=h.con/99,eye=(h.con*.6+45)/99;
 const x=p.x/(ZONE.w/2),y=(p.y-(ZONE.lo+ZONE.hi)/2)/((ZONE.hi-ZONE.lo)/2),out=Math.max(Math.abs(x),Math.abs(y)),inZ=p.inZ;
 const sit=mem.v==null?p.v:mem.v,diff=(sit-p.v)/10,hot=1-Math.min(1,Math.hypot(x-h.hot[0],y-h.hot[1])/2.2);const sharp=p.mov||0;
 let sw=inZ?T_.z+.13*hot+(g.s===2?T_.s2:0)-(out>.72?.13:0)-(g.b===3&&g.s<2?.24:0)-(g.b+g.s===0?.16:0):(out<1.55?T_.c:out<2.1?T_.c*.52:.05)*(1.24-eye*.42)*(1+sharp*.35)+(g.s===2?.12:0)-(g.b===3?.14:0);
 if(rnd()>clamp(sw,.02,.97))return null;
 // how far off he is: timing (seconds) and barrel (dx, dy)
 const same=mem.type===p.type?mem.run:0,fool=clamp(Math.abs(diff)*.026+sharp*.012+Math.max(0,p.v-93)*.0016-same*.010,0,.07),e=(diff>0?-1:1)*fool*(.55+.9*rnd())+n()*(T_.e-con*.018);
 const edge=Math.max(0,out-.55),off=edge*(.55-.15*eye)+sharp*.20-hot*.10-same*.05;const dx=n()*(.42+edge*.35)*(1.15-con*.3),dy=n()*(T_.y-con*.22)*(1+edge*.35)+(y>.4?.10:y<-.5?-.20:0)+(diff>.6?-.14:0)+n()*Math.max(0,off)+T_.b;
 return {e,dx:dx+(x>0?1:-1)*Math.max(0,off)*.6,dy,mode:g.s===2?'con':''}}
// the computer on the mound: what he throws and where, by the count
export function cpuPitch(P,h,g,mem,lvl,rnd=Math.random){const T=P.mix,ahead=g.s-g.b;let type=T[0];const r=rnd();
 if(g.b===3&&g.s<2)type=T[0];else if(T.length>1){const w=T.map((t,i)=>i===0?1.25-.2*g.s+.15*g.b:(.5+.22*g.s)*(mem.type===t?.55:1)*(lvl>.2||i===1?1:.25));let s=w.reduce((a,b)=>a+b,0)*r;for(let i=0;i<T.length;i++){s-=w[i];if(s<=0){type=T[i];break}}}
 const ctl=P.ctl/99,want=(g.b===3?.74:g.s===2&&g.b<2?.27:g.b>g.s?.57:.45)+(ctl-.5)*.2;const inZ=rnd()<want;const hw=ZONE.w/2,mid=(ZONE.lo+ZONE.hi)/2,hh=(ZONE.hi-ZONE.lo)/2;let x,y;const sx=h&&h.hot?-Math.sign(h.hot[0]||rnd()-.5):rnd()<.5?-1:1;
 const n=()=>(rnd()+rnd()-1);
 if(inZ){x=(sx*(.45+.35*ctl)+n()*.6*(1.2-ctl))*hw;y=mid+((/CB|CH|SI|SL/.test(type)?-.45:rnd()<.5?.45:-.5)+n()*.55*(1.2-ctl))*hh;x=clamp(x,-hw*.98,hw*.98);y=clamp(y,ZONE.lo+.01,ZONE.hi-.01)}
 else{const down=/CB|CH|SI|SL/.test(type)||rnd()<.45;x=down?n()*hw*.9:sx*hw*(1.18+.35*rnd());y=down?ZONE.lo-.07-.16*rnd():mid+n()*hh}
 return {type,x,y}}
// a thrown pitch's numbers from the pitcher's ratings: speed, movement. tired: 0 fresh .. 1 done
export const pitchOf=(P,type,tired=0,k=1)=>{const T=PITCH[type],v=(84+P.vel*.165)*T.k*(1-tired*.045)*k,m=(.55+P.mov/99*.75)*(1-tired*.3);return {type,v,mov:Math.hypot(...T.brk)/7*m,brk:[T.brk[0]*m,T.brk[1]*m]}};
export const inZone=(x,y)=>Math.abs(x)<ZONE.w/2+BR&&y>ZONE.lo-BR&&y<ZONE.hi+BR;
export const tired=(P,pc)=>clamp((pc-(38+P.sta*.62))/45,0,1);
export const defense=T=>{const D={};T.hit.forEach(h=>{if(h.pos!=='DH')D[h.pos]=h.glv});D.P=T.pit[0].glv??50;return D};

// a pitch thrown at (x, y) to a computer hitter: what happens. Used when you pitch, and to play halves you skip
export function face(g,P,p,h,D,mem,rnd=Math.random){const q={...p,inZ:inZone(p.x,p.y)},s=cpuSwing(q,h,g,mem,rnd);const o={swing:!!s,inZ:q.inZ};
 mem.run=mem.type===p.type?(mem.run||1)+1:1;mem.type=p.type;mem.v=mem.v==null?p.v:lerp(mem.v,p.v,.55);
 if(!s){o.what=q.inZ?'strike':'ball';o.look=true;return o}
 const c=contact(s.e,s.dx,s.dy,h,s.mode);o.s=s;if(!c||c.foul){o.what=c?'foul':'strike';o.tip=c;return o}o.hit=c;return o}
// one half inning (or the rest of it) between two computer teams
export function simHalf(g,bat,fld,rnd=Math.random){const D=defense(fld);let mem=g.mem||{},n=0;while(!g.over&&g.outs<3&&n++<400){const t=g.half,i=g.up[t],h=bat.hit[i],P=arm(g,fld,1-t);const w=cpuPitch(P,h,g,mem,.6,rnd),p=Object.assign(pitchOf(P,w.type,tired(P,g.pc[1-t])),{x:w.x,y:w.y});
  const o=face(g,P,p,h,D,mem,rnd);let up=g.up[t];if(o.what){pitched(g,o.what)}else{const F=flight(o.hit.ev,o.hit.la,o.hit.phi,[p.x*.6,p.y,-.2]);const R=play(F,[{spd:h.spd},...g.on.map(q=>q==null?null:{spd:bat.hit[q].spd})],D,{outs:g.outs});inPlay(g,R)}
  if(g.up[t]!==up)mem={v:mem.v}}
 g.mem=null;if(!g.over)endHalf(g)}
// who is pitching: the starter until he tires, then the bullpen in order
export function arm(g,T,t){let k=g.arm[t];if(k<T.pit.length-1&&tired(T.pit[k],g.pc[t])>.55){g.arm[t]=++k;g.pc[t]=0}return T.pit[k]}
