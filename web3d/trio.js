// Three on three, the way it is really played: half a court, twelve seconds to shoot, ones and twos, to 21 or whoever leads when the clock
// runs out, and a ball you win has to go back past the arc. The rules and everybody's brain, with no graphics (tests/trio_sim.mjs plays
// whole seasons of it). The dribbling, the shooting and the man-to-man defence are the ones from street.js; this adds the other four.
// A pass can be stolen because a hand really is in its way, a screen works because a body really is in his, and a rebound goes to whoever
// gets a hand on it first. You are always the man with the ball, or the man guarding it (until you switch).
import * as S from './street.js';
const hyp=Math.hypot,cl=(x,a,b)=>Math.max(a,Math.min(b,x)),lp=(a,b,t)=>a+(b-a)*t;
export const SPOTS=[[-6.95,1.1],[-5.5,5.25],[0,7.8],[5.5,5.25],[6.95,1.1],[-2.9,1.3],[2.9,1.3]];
// from a player's ratings (30 to 98) to what he can do out here
const n01=x=>cl((x-48)/44,0,1.1);
export const skill=a=>{const f=n01(a.fin),s=n01(a.sho),d=n01(a.def),v=n01(a.spd);return {sk:cl(.05+.45*f+.5*v,0,1.05),dk:cl(.05+.95*d,0,1.05),top:4.2+.9*v,rt:cl(.335-.16*d,.16,.35),shot:cl(.12+.80*s,.05,1),fin:f,sho:s,def:d,spd:v}};
/* o: {a:[{n,no,a:{sho,fin,def,spd},h}×3] yours (the first is you), b:[×3] theirs, D: how hard, up: your upgrades, rnd, to, time} */
export function match(o){const G={rnd:o.rnd||Math.random,up0:o.up||(()=>0),D:o.D||0,to:o.to||21,T:o.time||360,s:[0,0],turn:0,ev:[],t:0,over:false,ot:0,auto:o.auto||0,human:o.human||null,live:false,calls:0,me:0,lv:0};
 G.P=[...o.a,...o.b].map((m,i)=>({...S.body(0,0),i,t:i<3?0:1,m,k:skill(m.a),tall:1+(m.h||0)*.025,as:(i+3)%6,bx:{pts:0,reb:0,ast:0,stl:0,blk:0,deep:0,dunks:0,fga:0,fgm:0},nd:n01(m.a.fin)<.28,en:1,str:.45+.35*n01(m.a.fin)+.25*n01(m.a.def)+(m.h||0)*.16,spot:2,cut:0,scr:null,set:false,re:0,idle:0}));
 G.cov=(p,u)=>{let k=1;for(const q of G.P)if(q.t!==p.t)k*=1-S.cover(p,q,u??(S.handUp(q)||(q.hu>0?.84:false)))*(G.P[p.as]===q||q===G.B?1:.85);return 1-k};
 G.near=p=>{let b=G.B,v=-1;for(const q of G.P)if(q.t!==p.t){const c=S.cover(p,q,S.handUp(q))-(hyp(p.x-q.x,p.z-q.z)*.01);if(c>v){v=c;b=q}}return b};
 // hands between him and the rim, and whether a hand up really gets the ball: high enough, close enough, at the right moment
 G.front=p=>{let m=0;const r=hyp(p.x,p.z)||1;for(const q of G.P)if(q.t!==p.t&&((q.x-p.x)*-p.x+(q.z-p.z)*-p.z)/r>.25)m=Math.max(m,S.cover(p,q,true));return m};
 G.gets=(p,q,s,dd)=>{const j=s.kind==='jumper',w=(j?.015:.08)+(j?.07:.13)*q.k.def-(j?.03:.07)*p.k.fin+(q.tall-p.tall)*.8+(q.i===G.me&&!G.auto?.05:0);return q.stun<=0&&S.cover(p,q,true)>.8&&dd<(j?.80:.92)&&q.air>0&&Math.abs(q.air-.30)<w};
 G.on=why=>lost(G,why);G.up=k=>G.A&&G.A.i===0?G.up0(k):k==='rel'?((G.A?G.A.k.sho:.5)-.35)*4:0;checkBall(G,o.first??0);return G}
/* running: a man who sprints is a seventh quicker and has about four seconds of it in him; it comes back in eight. Tired legs are slower and
   take a little off his shot. want: he is trying to sprint now */
const wind=(p,want,dt)=>{p.sp=want&&p.en>(p.sp?0:.12)&&hyp(p.vx,p.vz)>1.2;p.en=cl(p.en+(p.sp?-dt/4:dt/8),0,1)},pace=p=>(p.sp?1.14:1)*(.92+.08*cl(p.en*4,0,1));
// whose numbers the shared code reads while it moves this man
const as=(G,p,def,f)=>{const a=G.opp,b=G.sk,c=G.lv;const e=p.t?G.D-.55:-.10;G.opp={top:(p.k.top+e*.35)*pace(p),rt:cl(p.k.rt-e*.16,.15,.5),shot:cl(p.k.shot+e*.55,.02,1)};G.lv=p.t?Math.max(0,G.D-.35):.1;G.sk=cl((def?p.k.dk:p.k.sk)+e*.42,0,1.1);if(G.human&&!p.t){G.opp.rt=G.human.rt;G.opp.err=G.human.err*(1.15-.3*p.k.sho);G.lv=0}const r=f();G.opp=a;G.sk=b;G.lv=c;return r};
const mates=(G,p)=>G.P.filter(q=>q.t===p.t&&q!==p),foes=(G,t)=>G.P.filter(q=>q.t!==t);
// a dead ball: checked at the top
export function checkBall(G,turn){G.turn=turn;G.mode='ball';const of=G.P.filter(p=>p.t===turn),df=foes(G,turn);const h=turn===0?of[0]:of.slice().sort((a,b)=>b.k.spd+b.k.sho*.6-a.k.spd-a.k.sho*.6)[0],w=of.filter(p=>p!==h).sort((a,b)=>a.k.sho-b.k.sho);
 const put=(p,x,z)=>{Object.assign(p,S.body(x,z),{cut:0,scr:null,set:false,cel:0});p.ry=0};put(h,0,8.6);put(w[0],-5.2,3.4);w[0].spot=1;put(w[1],5.5,4.9);w[1].spot=3;pair(G);for(const d of df){const o=G.P[d.as];put(d,o===h?0:o.x*.80,o===h?7.1:o.z*.80)}
 G.clear=false;G.clock=S.CLOCK;take(G,h);G.live=false;G.wait=.7;G.ev.push(['check',turn])}
// who guards whom: whatever pairing makes them run least
function pair(G){const of=G.P.filter(p=>p.t===G.turn),df=foes(G,G.turn);let b=null,v=1e9;for(const [i,j,k] of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){const c=hyp(of[0].x-df[i].x,of[0].z-df[i].z)+hyp(of[1].x-df[j].x,of[1].z-df[j].z)+hyp(of[2].x-df[k].x,of[2].z-df[k].z);if(c<v){v=c;b=[i,j,k]}}b.forEach((d,o)=>{df[d].as=of[o].i;of[o].as=df[d].i})}
const swap=(G,d,e)=>{const x=d.as;d.as=e.as;e.as=x;G.P[d.as].as=d.i;G.P[e.as].as=e.i;if(G.A)G.B=G.P[G.A.as]};
// he has the ball in his hands
function take(G,p,by){G.mode='ball';G.A=p;G.B=G.P[p.as];G.shot=null;G.ps=null;G.b=null;G.hand=p.x>0?-1:1;G.cd=0;G.rc=0;G.xs=0;G.sp=0;G.sb=-9;G.hist=[];G.fakes=G.fakes||0;G.idle=0;G.eu=null;G.lm='';G.ch=0;p.post=false;G.ai={t:.18+G.rnd()*.25,load:0,side:G.rnd()<.5?-1:1,n:0,mode:'probe',seen:0};G.think=.12;p.cut=0;p.scr=null;p.set=false;p.air=-1;p.busy=0;p.kind='';if(by)G.from={p:by,t:G.t};else G.from=null;G.sw=false}
// the other side has it now
function flip(G,p){G.turn=p.t;pair(G);G.clear=hyp(p.x,p.z)<S.ARC+.1;G.clock=S.CLOCK;for(const q of G.P){q.cut=0;q.scr=null;q.set=false}take(G,p);G.ev.push(['ball',p.i,G.clear])}
// street.js calls this when a possession is lost: a strip, a poke, a steal, or the clock
function lost(G,why){if(why==='clock'){G.ev.push(['clock',G.turn]);checkBall(G,1-G.turn);return}const d=G.B;d.bx.stl++;G.ev.push(['steal',d.i,why]);d.stun=0;flip(G,d)}
// ---------------------------------------------------------------- passing
const LOB=D=>1.25+D*.10,wayY=(L,u)=>lp(1.35,L.lob&&hyp(L.tx,L.tz)<3?1.9:1.35,u)+(L.lob?LOB(L.D):.10)*4*u*(1-u),HAND=(G,d,p)=>(.26+.22*d.k.def+(d.t?G.D*.05:0)+(d.i===G.me&&!G.auto?.10:0))*(hyp(d.x-p.x,d.z-p.z)<1.1?.45:1);
// the way a pass would go, and by how much it clears the nearest hand on the way (below 0 somebody gets it)
export const lane=(G,p,q,lob)=>{const D=hyp(q.x-p.x,q.z-p.z)||1,T=D/(lob?8.2:12.5),L={T,D,lob,tx:cl(q.x+q.vx*T*.8,-7.4,7.4),tz:cl(q.z+q.vz*T*.8,-.6,10.8),gap:9,who:null};for(const d of foes(G,p.t)){if(d.stun>0)continue;const R=HAND(G,d,p),run=2.4+1.6*d.k.def;for(let k=1;k<8;k++){const u=k/8;if(wayY(L,u)>2.28*d.tall-.05)continue;const r=hyp(lp(p.x,L.tx,u)-d.x-d.vx*Math.min(.2,u*T),lp(p.z,L.tz,u)-d.z-d.vz*Math.min(.2,u*T))-R-run*Math.max(0,u*T-.16);if(r<L.gap){L.gap=r;L.who=d}}}
 // and nobody's body may be standing in the way, a team-mate's either
 if(!lob)for(const d of G.P){if(d===p||d===q)continue;const ex=L.tx-p.x,ez=L.tz-p.z,u=((d.x-p.x)*ex+(d.z-p.z)*ez)/(D*D||1);if(u<.05||u>.95)continue;const r=hyp(p.x+ex*u-d.x,p.z+ez*u-d.z)-.42;if(r<L.gap){L.gap=r;L.who=d}}return L};
// how good a look a team-mate would have if he caught it now (points you would expect), and whether the ball gets there
export const look=(G,p,q)=>{const a=lane(G,p,q,false),b=lane(G,p,q,true),L=a.gap>.12||a.gap>=b.gap?a:b,r=hyp(L.tx,L.tz);let k=1;for(const d of foes(G,p.t))k*=1-S.cover({x:L.tx,z:L.tz},{x:lp(d.x,L.tx,cl(L.T*.5/Math.max(.5,hyp(d.x-L.tx,d.z-L.tz)/3),0,.6)),z:lp(d.z,L.tz,cl(L.T*.5/Math.max(.5,hyp(d.x-L.tx,d.z-L.tz)/3),0,.6))},true);const c=1-k,two=S.far(L.tx,L.tz);
 const v=G.clear?(r>S.ARC?.9*(1-c*.6):.1):as(G,q,false,()=>r<2.7?S.odds(G,'layup',r,c):r<8.4?S.odds(G,'jumper',r,c)*(two?2:1)*(r>7.9?.8:1):.1);return {q,v,gap:L.gap,lob:L===b,c,two}};
export const best=(G,p,min=.05)=>mates(G,p).map(q=>look(G,p,q)).filter(l=>l.gap>min).sort((a,b)=>b.v-a.v)[0]||null;
export function pass(G,q,lob){const p=G.A;if(G.mode!=='ball'||G.shot||p.busy>.1||p.stun>0||!q||q===p||q.t!==p.t)return false;if(lob==null){const l=look(G,p,q);lob=l.lob}const L=lane(G,p,q,lob);G.mode='pass';G.ps={p,q,lob,t:-.22,T:Math.max(.16,L.T),x0:p.x,z0:p.z,tx:L.tx,tz:L.tz,y0:1.35,h:lob?LOB(L.D):.10};p.vx*=.4;p.vz*=.4;p.busy=.36;p.kind='pass';p.fx=L.tx;p.fz=L.tz;q.set=false;q.scr=null;G.ev.push(['pass',p.i,q.i,lob]);return true}
// the man the stick points at, or the one with the best look when it points at nobody
export function mateAt(G,x,y){const p=G.A,l=hyp(x,y);if(l<.3){const b=mates(G,p).map(q=>look(G,p,q)).sort((a,c)=>c.v*(c.gap>.05?1:.3)-a.v*(a.gap>.05?1:.3))[0];return b&&b.q}return mates(G,p).sort((a,b)=>dt_(b)-dt_(a))[0];function dt_(q){const d=hyp(q.x-p.x,q.z-p.z)||1;return ((q.x-p.x)*x-(q.z-p.z)*y)/d/l}}
export function callScreen(G,q){const p=G.A;if(G.mode!=='ball'||G.clear||G.shot)return false;q=q||mates(G,p).sort((a,b)=>hyp(a.x-p.x,a.z-p.z)-a.k.fin*1.5-hyp(b.x-p.x,b.z-p.z)+b.k.fin*1.5)[0];if(!q||q.scr)return false;q.scr={t:0,side:0};q.cut=0;G.ev.push(['screen',q.i]);return true}
// ---------------------------------------------------------------- the shot has left his hands: the view (or the sim) flies it and says what became of it
export function made(G){const s=G.shot,p=G.A,v=s.two?2:1;G.s[G.turn]+=v;p.bx.pts+=v;p.bx.fgm++;if(s.two)p.bx.deep++;if(s.kind==='dunk')p.bx.dunks++;let by=null;if(G.from&&s.up-G.from.t<3.2){G.from.p.bx.ast++;by=G.from.p.i}G.ev.push(['made',p.i,v,by,s.kind]);G.shot=null;const t=G.turn;if(ends(G))return;
 // out of the net into the hands of the side that gave it up; everybody else gets back
 G.turn=1-t;pair(G);loose(G,{x:0,y:2.72,z:0,vx:0,vy:-3.2,vz:.3},1-t)}
export function missed(G,b){const s=G.shot;G.shot=null;G.ev.push(['miss',G.A.i]);if(ends(G))return;loose(G,b,null,s?s.by:G.turn)}
export function blocked(G,b){const s=G.shot,d=s.bk;d.bx.blk++;G.ev.push(['block',d.i,G.A.i]);G.shot=null;if(ends(G))return;loose(G,b,null,G.turn,1)}
function ends(G){const [a,b]=G.s,m=Math.max(a,b);if(G.ot?m>=G.ot:m>=G.to||G.T<=0&&a!==b){G.over=true;G.mode='dead';G.ev.push(['end']);return true}if(!G.ot&&G.T<=0){G.ot=m+2;G.ev.push(['ot'])}return false}
function loose(G,b,own=null,shotBy=null,blk=0){G.mode='loose';G.b=b;G.own=own;G.by=shotBy;G.lt=0;G.blk=blk;G.A=null;G.B=null;for(const p of G.P){p.scr=null;p.set=false;p.cut=0;if(p.busy>.1)p.busy=.1}}
// where a loose ball comes down to a height
export const lands=(b,h)=>{const g=9.81,d=b.vy*b.vy+2*g*(b.y-h),t=d<0?0:(b.vy+Math.sqrt(d))/g;return {t,x:b.x+b.vx*t,z:b.z+b.vz*t}};
export const jumpY=p=>{if(p.air<0)return 0;const J=cl(p.air/.70,0,1);return .52*4*J*(1-J)};
const top_=p=>2.28*p.tall+jumpY(p);
function chase(G,dt,inp){const b=G.b;G.lt+=dt;for(let k=0,h=dt/2;k<2;k++){b.vy-=9.81*h;b.x+=b.vx*h;b.y+=b.vy*h;b.z+=b.vz*h;if(b.y<.12){b.y=.12;if(b.vy<0){if(b.vy<-1)G.ev.push(['bounce']);b.vy*=-.76;b.vx*=.80;b.vz*=.80}}if(b.z<-.38+.12&&b.vz<0&&Math.abs(b.x)<.92&&b.y>2.9&&b.y<4){b.z=-.26;b.vz*=-.6}}
 if(b.y<1.85)for(const p of G.P){const dx=b.x-p.x,dz=b.z-p.z,d=hyp(dx,dz)||.01;if(d<.30){const nx=dx/d,nz=dz/d,vn=b.vx*nx+b.vz*nz;b.x=p.x+nx*.30;b.z=p.z+nz*.30;if(vn<0){b.vx-=1.5*vn*nx;b.vz-=1.5*vn*nz}}}
 if(Math.abs(b.x)>7.95||b.z<-1.35||b.z>11.6){const t=G.own??(G.last!=null?1-G.last:1-(G.by??G.turn));G.ev.push(['out',t]);checkBall(G,t);return}
 const hi=lands(b,2.45),lo=lands(b,.9),at=hi.t>.05?hi:lo;G.land=at;
 // yours is the nearest of your men to where it is coming down
 const mine=G.P.filter(p=>p.t===0).sort((x,y)=>hyp(x.x-at.x,x.z-at.z)-hyp(y.x-at.x,y.z-at.z))[0];if(!G.sw||G.P[G.me].t)G.me=mine.i;
 for(const p of G.P){if(p.stun>0){p.vx*=1-dt*6;p.vz*=1-dt*6;continue}if(p.air>=0){p.vx*=1-dt*2;p.vz*=1-dt*2;continue}
  const you=p.i===G.me&&!G.auto&&inp&&hyp(inp.x,inp.y)>.25,near=G.P.filter(q=>q.t===p.t).sort((x,y)=>hyp(x.x-at.x,x.z-at.z)-hyp(y.x-at.x,y.z-at.z)).indexOf(p);
  if(G.own!=null&&p.t!==G.own){back(G,p,dt);continue}
  if(you){S.go(p,inp.x,-inp.y,5*pace(p),18,dt);continue}
  if(G.own!=null&&near>0){spread(G,p,dt);continue}
  if(near===2&&G.own==null){const o=G.P[p.as];S.go(p,cl((o.x*.7-p.x)*2,-1,1),cl((o.z*.7-p.z)*2,-1,1),3.6,12,dt);continue}
  const want=.12,ex=at.x-p.x,ez=at.z-p.z+(at.z>.4?0:.2),l=hyp(ex,ez),m=cl((l-want)*3.2,0,1);p.rt_=(p.rt_||0);if(G.lt<p.k.rt*.8){p.vx*=1-dt*2;p.vz*=1-dt*2;continue}S.go(p,ex/(l||1)*m,ez/(l||1)*m,p.k.top,16,dt);
  if(G.own==null&&l<1&&hi.t>.05&&hi.t<.34&&!p.jr&&(p.i!==G.me||G.auto)){p.jr=1;S.jump(p)}}
 if(G.lt<.10||G.own!=null&&b.y>1.9)return;
 // the first hand on it: he has to be under it and high enough, and when two are, the higher and the closer one takes it
 let w=null,v=-9;for(const p of G.P){if(p.stun>0||G.own!=null&&p.t!==G.own)continue;const r=hyp(b.x-p.x,b.z-p.z),T=top_(p);if(r>.58||b.y>T||b.y<.05)continue;const q=(T-b.y)*.5-r+(p.t!==G.by?.02:0)+p.k.fin*.10;if(q>v){v=q;w=p}}
 if(w){const off=G.own==null&&w.t===G.by;for(const p of G.P)p.jr=0;if(G.own==null&&!G.blk)w.bx.reb++;G.ev.push(['got',w.i,off?1:0,G.own!=null?1:0]);if(off){G.turn=w.t;pair(G);G.clock=S.CLOCK;G.clear=false;take(G,w)}else flip(G,w);w.land=b.y>1.9?.2:0;w.busy=.10}}
// getting back: the men who do not have it find their man and stay on the rim's side of him
function back(G,p,dt){const o=G.P[p.as],r=hyp(o.x,o.z)||1,tx=o.x*(1-1.6/Math.max(r,2.4)),tz=o.z*(1-1.6/Math.max(r,2.4))+.4,l=hyp(tx-p.x,tz-p.z);S.go(p,(tx-p.x)/(l||1)*Math.min(1,l*2),(tz-p.z)/(l||1)*Math.min(1,l*2),p.k.top*.9,13,dt)}
// ---------------------------------------------------------------- without the ball, on offence
function pickSpot(G,p){const a=G.A||{x:0,z:1},o=mates(G,p).find(q=>q!==G.A)||a,big=p.k.fin-p.k.sho;let b=p.spot,v=-99;SPOTS.forEach(([x,z],i)=>{const low=i>4;if(G.clear&&low)return;const da=hyp(x-a.x,z-a.z),dq=hyp(x-o.x,z-o.z),ds=hyp(x-p.x,z-p.z);let q=-ds*.20-Math.max(0,3.4-da)*1.5-Math.max(0,4-dq)*1.1+(low?big*2.2-.7:-big*1.1)+(i===p.spot?.45:0)-(o.spot===i?3:0);if(q>v){v=q;b=i}});p.spot=b}
function run(G,p,x,z,top,dt,acc=14){const ex=x-p.x,ez=z-p.z,l=hyp(ex,ez),m=cl(l*1.8,0,1);if(l<.10){S.go(p,0,0,top,acc,dt);return l}
 // round a body that stands in the way instead of through it
 let ux=ex/l,uz=ez/l;for(const q of G.P){if(q===p)continue;const dx=q.x-p.x,dz=q.z-p.z,f=dx*ux+dz*uz,s=dx*uz-dz*ux;if(f>0&&f<1.5&&f<l&&Math.abs(s)<.8){const k=(1-f/1.5)*(1-Math.abs(s)/.8)*1.1,sg=s>0?1:-1;ux+=-uz*sg*k*1;uz+=ux*sg*k*1;const n=hyp(ux,uz)||1;ux/=n;uz/=n}}
 S.go(p,ux*m,uz*m,top,acc,dt);return l}
function spread(G,p,dt){p.re-=dt;if(p.re<=0){p.re=.8+G.rnd()*.7;pickSpot(G,p)}const [x,z]=SPOTS[p.spot];run(G,p,x,z,p.k.top*(G.clear?.95:.78),dt)}
function offBall(G,p,dt){const a=G.A,d=G.P[p.as];if(p.stun>0){p.vx*=1-dt*6;p.vz*=1-dt*6;return}
 if(G.mode==='pass'&&G.ps.q===p){const T=Math.max(.05,G.ps.T-G.ps.t),ex=G.ps.tx-p.x,ez=G.ps.tz-p.z,l=hyp(ex,ez);const v=Math.min(p.k.top,l/T);S.go(p,ex/(l||1),ez/(l||1),v,26,dt);return}
 // a screen: get to the side of the man on the ball, stop dead, and roll (or pop) once it has been used
 if(p.scr&&a){const s=p.scr,b=G.B;s.t+=dt;if(!s.side)s.side=p.x>a.x?1:-1;const r=hyp(b.x,b.z)||1,ux=-a.x/(hyp(a.x,a.z)||1),uz=-a.z/(hyp(a.x,a.z)||1),px=-uz,pz=ux,sd=Math.sign((p.x-b.x)*px+(p.z-b.z)*pz)||1;const tx=b.x+px*sd*.70-ux*.05,tz=b.z+pz*sd*.70-uz*.05;
  if(!p.set){const l=run(G,p,tx,tz,p.k.top*.95,dt,17);if(l<.28){p.set=true;s.at=G.t;p.vx=p.vz=0;s.side=sd}else if(s.t>2.4)p.scr=null}
  else{p.vx*=1-dt*20;p.vz*=1-dt*20;const past=hyp(a.x,a.z)<hyp(p.x,p.z)-.1;if(s.hit&&G.t-s.hit>.32||past||G.t-s.at>1.5||G.shot){p.set=false;p.scr=null;if(p.k.fin>=p.k.sho*.9)p.cut=1.5;else{p.re=0}}}return}
 p.set=false;if(p.cut>0){p.cut-=dt;const s=Math.sign(p.x)||1,l=run(G,p,s*.95,.95,p.k.top*1.04,dt,17);if(l<.5)p.cut=Math.min(p.cut,.35);if(p.cut<=0)p.re=0;return}
 // his man is close and on the wrong side of him: go to the rim behind him
 if(!G.clear&&!G.shot&&a&&G.mode==='ball'){p.idle+=dt;const r=hyp(p.x,p.z)||1,dd=hyp(d.x-p.x,d.z-p.z),front=((d.x-p.x)*-p.x+(d.z-p.z)*-p.z)/(dd*r||1);if(p.idle>1&&r>3.4&&(front<.35&&dd<1.9||p.idle>3.2)&&!mates(G,p).some(q=>q.cut>0)&&hyp(a.x,a.z)>3.5&&G.rnd()<dt*(1.1+p.k.spd)){p.cut=1.25;p.idle=0;return}}
 spread(G,p,dt)}
// ---------------------------------------------------------------- without the ball, on defence
function offD(G,p,dt){const o=G.P[p.as],a=G.A||(G.ps&&G.ps.q);if(p.stun>0){p.vx*=1-dt*6;p.vz*=1-dt*6;return}if(p.air>=0){p.vx*=1-dt*2.5;p.vz*=1-dt*2.5;return}const ro=hyp(o.x,o.z)||1;
 // a pass is on its way to his man: close out
 if(G.mode==='pass'&&G.ps.q===o){const g=1.0,x=G.ps.tx*(1-g/(hyp(G.ps.tx,G.ps.tz)||1)),z=G.ps.tz*(1-g/(hyp(G.ps.tx,G.ps.tz)||1));run(G,p,x,z,p.k.top*1.02,dt,17);return}
 if(G.shot&&G.shot.done){const k=cl(1-.95/ro,.35,1);run(G,p,o.x*k,o.z*k,p.k.top*.9,dt);return}   // box out
 if(a&&!G.clear&&G.B){const ra=hyp(a.x,a.z)||1,b=G.B,rb=hyp(b.x,b.z),fr=((b.x-a.x)*-a.x+(b.z-a.z)*-a.z)/ra,beat=ra<6.4&&(fr<.15||b.stun>.12);
  if(beat){// he is by his man: the nearest helper steps into the lane, the other one splits the two who are left
   const H=G.P.filter(q=>q.t===p.t&&q!==b).map(q=>{const k=cl((q.x*a.x+q.z*a.z)/(ra*ra),.12,.8);return {q,d:hyp(q.x-a.x*k,q.z-a.z*k)}}).sort((x,y)=>x.d-y.d);
   if(H[0].q===p){const s=G.shot;if(s&&!s.done&&hyp(p.x-a.x,p.z-a.z)<1.5&&s.t>p.k.rt*.7&&!p.jh){p.jh=1;S.jump(p);return}const k=cl(1-1.15/ra,.18,.72);run(G,p,a.x*k,a.z*k,p.k.top*1.02,dt,18);return}
   const m=G.P[H[0].q.as];run(G,p,lp(o.x,m.x,.32)*.74,lp(o.z,m.z,.32)*.74,p.k.top,dt);return}}
 p.jh=0;
 // otherwise: between his man and the rim, a step toward the ball, further off a man who cannot shoot
 const bx=a?a.x:0,bz=a?a.z:6,db=hyp(o.x-bx,o.z-bz)||1,sag=cl(1.0+db*.10-o.k.sho*.5+(G.clear?.4:0),.75,2.1),kr=cl(sag/ro,0,.7),kb=cl(.42/db*(1+db*.18),0,.3);const x=o.x*(1-kr)+(bx-o.x)*kb,z=o.z*(1-kr)+(bz-o.z)*kb;run(G,p,x,z,p.k.top,dt,16)}
// ---------------------------------------------------------------- the computer with the ball
function brain(G,p,q,dt){const r=hyp(p.x,p.z)||1;if(G.shot||p.busy>0||p.stun>0){as(G,p,false,()=>S.attack(G,p,q,dt));return}
 if(G.clear){// take it back past the arc, away from the man on him, or give it to somebody already out there
  G.think-=dt;if(G.think<=0){G.think=.3;const m=best(G,p,.35);if(m&&hyp(m.q.x,m.q.z)>S.ARC+.1&&(hyp(p.x-q.x,p.z-q.z)<1.6||r<3.5)&&G.t-(G.lastP||-9)>.8){G.lastP=G.t;pass(G,m.q,m.lob);return}}
  let ux=p.x/r,uz=p.z/r;if(uz<.25){ux=(Math.sign(p.x)||1)*.75;uz=.66}const dd=hyp(p.x-q.x,p.z-q.z);if(dd<2){const s=((q.x-p.x)*uz-(q.z-p.z)*ux)>0?-1:1;ux+=uz*s*.7*(2-dd);uz+=-ux*s*.2}const n=hyp(ux,uz);if(p.x*Math.sign(ux)>7)ux=0;S.go(p,ux/n,Math.max(.2,uz/n),p.k.top,14,dt);return}
 // a screen early in the clock, a pass when somebody has the better look
 if(!G.scrd&&G.live&&G.clock<S.CLOCK-.7){G.scrd=1;if(G.rnd()<.30+.35*G.D)callScreen(G)}
 // somebody is coming to set a screen: wait for him, then go shoulder to shoulder past it
 const sc=mates(G,p).find(m=>m.scr);if(sc&&G.clock>2.5&&G.live){const w=sc.scr;if(!sc.set){const c=G.cov(p,true);if(c>.35||r>7.9){const s=sc.x>p.x?-1:1;S.go(p,s*.25,r>8.3?-.3:0,p.k.top*.5,10,dt);return}}
  else if(!w.hit||G.t-w.hit<.25){const ux=-p.x/r,uz=-p.z/r,sx=-uz,sz=ux,sd=Math.sign((sc.x-p.x)*sx+(sc.z-p.z)*sz)||1,tx=sc.x+sx*sd*.70+ux*.3,tz=sc.z+sz*sd*.70+uz*.3,l=hyp(tx-p.x,tz-p.z)||1;if(G.hand!==(Math.abs(sx)>.4?Math.sign(sx*sd):G.hand)&&hyp(q.x-p.x,q.z-p.z)<1.6&&!w.x){w.x=1;as(G,p,false,()=>S.crossOver(G,p,q,Math.sign(sx*sd)||1,1));return}S.go(p,(tx-p.x)/l,(tz-p.z)/l,p.k.top*1.05,17,dt);if(l<.35)w.hit=w.hit||G.t-.3;return}
  else if(!w.go){w.go=1;G.ai.mode='drive';G.ai.t=.5;G.ai.load=0}}
 G.think-=dt;if(G.think<=0&&G.ai.load<=0){G.think=lp(.34,.14,cl(p.k.sk+G.D*.2,0,1));const m=best(G,p,.08),me=as(G,p,false,()=>{const c=G.cov(p,true);return r<2.7?S.odds(G,'layup',r,c):r<8.3?S.odds(G,'jumper',r,c)*(S.far(p.x,p.z)?2:1):.15}),late=1-G.clock/S.CLOCK;const bar=Math.max(me+.12,lp(.98,.62,late)-(p.t?G.D*.05:0));
  if(m&&m.v>bar||m&&G.clock<3.2&&G.clock>.7&&m.v>me+.05){G.lastP=G.t;pass(G,m.q,m.lob);return}}

 // a strong man with a smaller one on him close to the rim turns his back and leans; then it is a drop step, or a step away from him
 {const dd=hyp(p.x-q.x,p.z-q.z),a=G.ai;if(a.po==null&&r<6.2&&r>2.6&&dd<1.5&&p.str>q.str+.04&&G.clock>3.5)a.po=G.rnd()<.35+.5*p.k.fin?G.t:0;
  if(a.po&&!G.shot){const e=G.t-a.po;if(dd<1.75&&r>2.35&&e<2.4&&G.clock>1.6){p.post=true;const w=Math.sin(G.t*2.2+p.i)*.25;S.go(p,(-p.x/r+(-p.z/r)*w)*.36,(-p.z/r-(-p.x/r)*w)*.36,p.k.top,12,dt);return}p.post=false;a.po=0;if(dd<1.3){const s=G.rnd()<.5?-1:1;if(r<4.2)drop(G,p,q,s,1);else as(G,p,false,()=>S.stepBack(G,p));return}}}
 as(G,p,false,()=>S.attack(G,p,q,dt))}
// ---------------------------------------------------------------- one step. inp: {x,y} the stick, y up toward the rim
export function step(G,dt,inp){if(G.over)return;G.t+=dt;
 for(const p of G.P){p.stun=Math.max(0,p.stun-dt);p.busy=Math.max(0,p.busy-dt);if(!p.busy)p.kind='';if(p.air>=0){p.air+=dt;if(p.air>.78)p.air=-1}}G.cd=Math.max(0,G.cd-dt);G.rc=Math.max(0,G.rc-dt);
 for(const p of G.P){const me=!G.auto&&p.i===G.me;wind(p,me?!!(inp&&inp.s):G.mode==='loose'?p.en>.3:p===G.A?G.clear||G.ai&&G.ai.mode==='drive':G.B===p&&G.A&&hyp(p.x,p.z)>hyp(G.A.x,G.A.z)+.1,dt);p.hu=Math.max(0,(p.hu||0)-dt);p.lc=Math.max(0,(p.lc||0)-dt);
  if(me){const f=!!(inp&&inp.f),still=hyp(p.vx,p.vz)<.7;p.br=f&&p!==G.A&&p.air<0?(still?(p.br||0)+dt:0):0;p.box=f&&(G.mode==='loose'||!!(G.shot&&G.shot.done));p.post=f&&p===G.A&&!G.shot&&!G.clear&&!G.eu&&hyp(p.x,p.z)<7&&hyp(p.x-G.B.x,p.z-G.B.z)<(p.post?1.7:1.35)}else{p.br=0;p.box=p.t!==G.turn&&!!(G.shot&&G.shot.done);if(p!==G.A)p.post=false}}
 if(G.wait>0){G.wait-=dt;if(G.wait<=0)G.live=true}else if(G.mode!=='loose'||G.own==null)G.T=Math.max(0,G.T-dt);
 if(G.mode==='loose'){chase(G,dt,inp);if(G.mode==='dead')return;bodies(G,dt);return}
 const you=!G.auto,st=inp&&hyp(inp.x,inp.y)>.12;
 if(G.mode==='pass'){fly(G,dt);if(G.mode==='loose'){bodies(G,dt);return}}
 const A=G.A,B=G.B;if(G.mode==='ball'){if(you)G.me=G.turn===0?A.i:G.sw&&G.P[G.me].t===0?G.me:B.i;
  if(G.live&&!G.shot){G.clock-=dt;if(G.clock<=0){lost(G,'clock');return}if(G.T<=0){if(ends(G))return}}
  if(G.shot&&!G.shot.up){G.shot.up=G.t;G.shot.jt=(G.rnd()-.35)*(.46-.26*G.B.k.def)}
  if(G.clear&&!G.shot&&hyp(A.x,A.z)>S.ARC+.05){G.clear=false;G.scrd=0;G.ev.push(['cleared',A.i])}
  G.hist.push({t:G.t,x:A.x,z:A.z,vx:A.vx,vz:A.vz,shot:!!G.shot});while(G.hist.length>60)G.hist.shift();
  if(A.busy>0&&A.kind==='hesi'&&A.busy<.13){A.vx=A.dir*4.9;A.vz=-3.2}
  // a euro step: hard to one side, then at the rim; the ball is in both hands now, so he shoots it or he passes it
  if(G.eu&&!G.shot){const e=G.t-G.eu.t,r=hyp(A.x,A.z)||1;if(e<.20){A.vx=G.eu.lx*4.4-A.x/r*2;A.vz=G.eu.lz*4.4-A.z/r*2}else if(e<.44){A.vx=-A.x/r*3.4-G.eu.lx*1.1;A.vz=-A.z/r*3.4-G.eu.lz*1.1}else{A.vx*=1-Math.min(1,dt*10);A.vz*=1-Math.min(1,dt*10)}}
  if(G.shot){const s=G.shot;s.t+=dt;if(s.kind==='jumper'){A.vx*=1-Math.min(1,dt*9);A.vz*=1-Math.min(1,dt*9)}else{const d=hyp(A.x,A.z)||1,sp=d>.75?Math.max(2.4,hyp(A.vx,A.vz)):0;A.vx=lp(A.vx,-A.x/d*sp,Math.min(1,dt*8));A.vz=lp(A.vz,-A.z/d*sp,Math.min(1,dt*8))}}}
 for(const p of G.P){const mine=you&&p.i===G.me;
  if(G.mode==='ball'&&p===A){if(!G.live&&!mine)continue;if(mine){if(A.stun>0){A.vx*=1-dt*7;A.vz*=1-dt*7}else if(!G.shot&&!A.busy&&!G.eu&&G.live){const top=(A.i?A.k.top+.25:5.05)*pace(A)*(A.post?.36:inp.f&&G.clear?.8:1);S.go(A,inp.x,-inp.y,top,16,dt)}}else brain(G,A,B,dt)}
  else if(p.t===G.turn)offBall(G,p,dt);
  else if(mine&&st){if(p.stun>0){p.vx*=1-dt*7;p.vz*=1-dt*7}else if(p.air<0&&!(p.busy>0&&p.kind==='lunge'))S.go(p,inp.x,-inp.y,(p.i?p.k.top+.15:5.0+G.up0('range')*.05)*pace(p)*(inp.f?.42:1),19,dt)}
  else if(G.mode==='ball'&&p===B&&G.live){const d=G.idle;as(G,p,true,()=>S.guard(G,p,A,dt));if(G.mode!=='ball'||G.A!==A)return;if(mine)G.idle=0}
  else if(p.stun>0||p.air<0||1)offD(G,p,dt)}
 if(G.mode==='ball'&&G.A===A&&G.shot&&!G.shot.done){}
 bodies(G,dt)}
function fly(G,dt){const s=G.ps;s.t+=dt;if(s.t<0){s.x0=s.p.x;s.z0=s.p.z;return}const u=cl(s.t/s.T,0,1),x=lp(s.x0,s.tx,u),z=lp(s.z0,s.tz,u),y=lp(s.y0,s.lob&&hyp(s.tx,s.tz)<3?1.9:1.35,u)+s.h*4*u*(1-u);s.x=x;s.y=y;s.z=z;
 for(const d of G.P){if(d.t===s.p.t||d.stun>0||s.t<.12||u>.88)continue;const R=HAND(G,d,s.p);if(hyp(d.x-x,d.z-z)<R&&y<top_(d)-.05){d.bx.stl++;G.ev.push(['pick',d.i,s.p.i]);flip(G,d);return}}
 // a body in the way stops it
 if(y<1.72*1.08&&u>.06&&u<.94)for(const d of G.P){if(d===s.p||d===s.q)continue;if(hyp(d.x-x,d.z-z)<.27){const k=hyp(s.tx-s.x0,s.tz-s.z0)||1;loose(G,{x,y,z,vx:-(s.tx-s.x0)/k*2.2+(x-d.x)*3,vy:1,vz:-(s.tz-s.z0)/k*2.2+(z-d.z)*3},null,s.p.t);return}}
 if(u>=1){const q=s.q;if(hyp(q.x-s.tx,q.z-s.tz)<1.15&&q.stun<=0){const p=s.p;take(G,q,p);q.busy=.08;q.kind='catch';G.ev.push(['catch',q.i,p.i]);G.scrd=G.scrd||0}else loose(G,{x,y,z,vx:(s.tx-s.x0)/s.T*.6,vy:0,vz:(s.tz-s.z0)/s.T*.6},null,s.p.t)}}
// how much of the room the first of two gives when one has the ball: a dribbler goes round a man, unless he has turned his back and is
// leaning on him, and then it is strength against strength
const push=(G,a,b)=>{const p=G.A===a?a:b,q=p===a?b:a,w=p.post?cl(.5+(q.str-p.str)*.9+(q.br>0?.12:0),.18,.82):.75-cl((p.str-q.str)*.25,-.1,.15);return p===a?w:1-w};
// two men run into each other. v: how fast they close. A hard one is felt by the lighter man, and a man who was standing his ground in
// front of a dribbler has drawn a charge. True when that ends the possession
function meet(G,a,b,nx,nz,v){if(v<1.5||G.mode!=='ball')return false;const p=G.A===a?a:G.A===b?b:null;if(G.t-(a.hitT||-9)<.45||G.t-(b.hitT||-9)<.45)return false;a.hitT=b.hitT=G.t;G.ev.push(['bump',a.i,b.i,v]);
 if(!p||p.air>=0)return false;const q=p===a?b:a,s=hyp(p.vx,p.vz)||1,front=((q.x-p.x)*p.vx+(q.z-p.z)*p.vz)/(hyp(q.x-p.x,q.z-p.z)*s||1);
 if(q.br>.22&&hyp(q.vx,q.vz)<.7&&front>.72&&s>2.6&&!p.post&&hyp(q.x,q.z)>1.2){G.ev.push(['charge',q.i,p.i]);p.stun=.6;checkBall(G,q.t);return true}
 const k=cl((p.str-q.str)*1.2+(s-3)*.12,-.3,.5);if(k>.12&&front>.5)q.stun=Math.max(q.stun,.10+k*.25);else if(front>.6){p.vx*=.62;p.vz*=.62}return false}
// nobody runs through anybody: they push apart, and a man who hits a set screen loses a step
function bodies(G,dt){for(const p of G.P)S.put(p,dt);const R=.62;for(let i=0;i<6;i++)for(let j=i+1;j<6;j++){const a=G.P[i],b=G.P[j],dx=a.x-b.x,dz=a.z-b.z,d=hyp(dx,dz)||.01;if(d>=R)continue;const wa=a.set?0:G.A&&(a===G.A||b===G.A)&&a.t!==b.t?push(G,a,b):a.t!==b.t&&(a.box||b.box)?(a.box&&b.box?.5:a.box?.22:.78):.5,wb=b.set?0:1-(a.set?0:wa),wA=b.set?1:wa,k=(R-d)/d;a.x+=dx*k*wA;a.z+=dz*k*wA;b.x-=dx*k*wb;b.z-=dz*k*wb;
  const nx=dx/d,nz=dz/d,va=a.vx*nx+a.vz*nz,vb=b.vx*nx+b.vz*nz;if(a.t!==b.t&&!a.set&&!b.set&&meet(G,a,b,nx,nz,vb-va))return;if(va<0&&!a.set){a.vx-=va*nx*.9;a.vz-=va*nz*.9}if(vb>0&&!b.set){b.vx-=vb*nx*.9;b.vz-=vb*nz*.9}
  if(a.t!==b.t){const s=a.set?a:b.set?b:null,h=s===a?b:a;if(s&&s.scr&&!s.scr.hit&&h===G.B&&h.air<0){s.scr.hit=G.t;h.stun=Math.max(h.stun,.42-.20*h.k.def);G.ev.push(['hit',s.i,h.i]);const e=G.P[s.as];
    // they switch, the way three-on-three teams do, when the other man is there to take it
    if(G.A&&hyp(e.x-G.A.x,e.z-G.A.z)<2.6)swap(G,h,e)}}}
 for(const p of G.P){p.x=cl(p.x,-7.7,7.7);p.z=cl(p.z,-.9,11.4)}}
// your buttons
// your pump fake: how soon the man in front of you bites is up to him
export const fakeMe=G=>as(G,G.B,true,()=>S.fake(G,G.A,G.B));
/* the skill stick. With the ball, x and y as he sees the rim (y toward it): to the side a crossover, or a hesitation if the ball is already
   there; at the rim a spin; away from it a step back; slanting back a side step; going to the rim close in, a euro step. Backing a man down:
   to the side a drop step, away a turnaround, at the rim a shoulder fake. One move runs into the next as long as it is a different one and he
   has legs left. On defence: a lunge to the side, hands up, or a planted chest (hold BODY) */
export function flick(G,x,y){if(G.mode!=='ball'||!G.live)return '';const p=G.P[G.me];if(!p||p.stun>0||p.air>=0)return '';
 if(p!==G.A){if(p.t===G.turn)return '';if(Math.abs(x)>.5){if(p.lc>0||p.en<.10||p.busy>0)return '';p.busy=.17;p.kind='lunge';p.dir=Math.sign(x);p.vx=Math.sign(x)*(6.1+p.k.spd*.5);p.vz=-y*2.4;p.lc=.62;p.en-=.10;G.ev.push(['lunge',p.i]);return 'lunge'}if(y>.5){p.hu=.95;return 'hands'}return ''}
 if(G.clear||G.shot||G.eu)return '';const q=G.B,r=hyp(p.x,p.z)||1,s=Math.abs(x)>.38?Math.sign(x):0;
 if(p.busy>.07)return '';const want=p.post?(s?'drop':y<0?'turn':'fake'):y<-.38&&s?'side':y<-.5?'back':s&&r<4.7&&r>1.3&&-(p.vx*p.x+p.vz*p.z)/r>1.7?'euro':s?(s===G.hand?'hesi':'cross'):'spin';
 // one into the next: only if it is another one, and it takes something out of him
 if(G.cd>0){if(want===G.lm||p.en<.14||G.t-(G.lt_||-9)<.24)return '';G.cd=0;p.en-=.09;G.ch=(G.ch||0)+1}else G.ch=0;
 const ok=want==='drop'?drop(G,p,q,s,0):want==='turn'?S.stepBack(G,p):want==='fake'?fakeMe(G):want==='side'?sideStep(G,p,s):want==='back'?S.stepBack(G,p):want==='euro'?euro(G,p,s):want==='hesi'?S.hesi(G,p,q,0):want==='cross'?S.crossOver(G,p,q,s,0):S.spin(G,p,q,-G.hand,0);
 if(!ok)return '';p.post=false;G.lm=want;G.lt_=G.t;if(G.ch>1)G.ev.push(['combo',p.i,G.ch]);return want}
function euro(G,p,s){const r=hyp(p.x,p.z)||1,ux=-p.x/r,uz=-p.z/r,k=(Math.sign(-uz)||1)===s?1:-1;p.kind='euro';p.dir=s;p.busy=.30;G.eu={t:G.t,lx:-uz*k,lz:ux*k,s};G.hand=s;G.cd=.6;G.ev.push(['euro',p.i]);return true}
function sideStep(G,p,s){if(p.busy>0||G.shot)return false;const r=hyp(p.x,p.z)||1;p.kind='back';p.busy=.28;p.vx=s*4.7+p.x/r*1.2;p.vz=p.z/r*1.4;G.cd=.9;G.sb=G.t;G.hand=s;G.ev.push('back');G.xs=Math.max(0,(G.xs||0)-1);return true}
// out of the post: a long step round the man he was leaning on. He is beaten if he was leaning back
function drop(G,p,q,s,who){const r=hyp(p.x,p.z)||1,ux=-p.x/r,uz=-p.z/r,near=hyp(p.x-q.x,p.z-q.z)<1.35;let lx=-uz,lz=ux;if(Math.sign(lx||1)!==s){lx=-lx;lz=-lz}p.kind='spin';p.dir=s;p.busy=.38;p.vx=ux*3.6+lx*3.0;p.vz=uz*3.6+lz*3.0;G.hand=s;G.cd=.9;p.post=false;G.ev.push('spin');
 const lean=q.vx*p.x+q.vz*p.z;/* above 0 he is pushing out, away from the rim */if(near&&q.stun<=0&&q.air<0&&(G.dp=(G.dp||0)+1)%3){q.stun=(who?.18:.26)+(lean>.3?.12:0);G.ev.push('spun')}return true}
export const jumpMe=G=>{const p=G.P[G.me];return p&&(G.mode==='loose'||p.t!==G.turn)&&S.jump(p)};
export function switchMe(G){if(G.turn!==1&&G.mode!=='loose')return;const L=G.P.filter(p=>p.t===0&&p.i!==G.me).sort((a,b)=>hyp(a.x,a.z)-hyp(b.x,b.z));G.me=L[0].i;G.sw=G.mode!=='ball'||L[0]!==G.B;return true}
export function reachMe(G){if(G.mode!=='ball'||G.turn!==1||G.shot)return false;const p=G.P[G.me],q=G.A,o=G.B;if(p!==o){if(p.stun>0||G.rc>0)return false;G.rc=.5;if(hyp(p.x-q.x,p.z-q.z)<1.2&&(q.kind==='cross'&&q.busy>.12||G.ai.load>0&&!G.ai.feint)){G.B=p;lost(G,'steal');return true}p.stun=.45;G.ev.push(['reach',p.i]);return false}const was=G.ev.length;const r=S.reach(G);if(!r)for(let i=was;i<G.ev.length;i++)if(G.ev[i]==='reach')G.ev[i]=['reach',p.i];return r}
