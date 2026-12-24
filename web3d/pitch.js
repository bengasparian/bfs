// Five a side soccer: the rules, the running, the ball and both teams' brains, with no graphics (tests/pitch_sim.mjs plays whole matches on it).
// Metres and seconds, the centre spot at 0,0. You (team 0) attack the goal at z = -PL. No dice for who scores: a keeper saves what he can
// reach in the time he has, a tackle works because the ball was away from the other man's foot, a pass is lost because somebody was in the
// lane. The ball is never glued to anyone: a man who runs with it pushes it ahead, and between two touches it only rolls.
const H=Math.hypot,cl=(x,a,b)=>Math.max(a,Math.min(b,x)),lp=(a,b,t)=>a+(b-a)*t;
export const PW=14,PL=23,GW=4,GH=2,BOX=7.5,BXW=7,SPOT=7,HALF=110,BR=.11,ND=1.3;
const VM=7.3,DRAG=.0133,ROLL=.95,G_=9.81;
export const goalOf=t=>t?PL:-PL;                // the goal a team shoots at
const HOME=[[0,-4.5],[-6,2.5],[6,2.5],[0,10]];  // up front, two midfielders, a defender (for a team attacking -z), when nobody has done anything yet
const man=(t,i)=>({t,i,k:t*4+i,x:0,z:0,vx:0,vz:0,f:t?0:Math.PI,stun:0,cd:0,down:0,jab:0,sl:0,tt:0,ft:1,wind:0,sk:0,dk:0,go:0,age:0,lean:0,hold:0,en:1,pr:0,sh:0,con:0,bite:0,bs:0,hop:0,ch:0,ms:1,bw:0,give:0,shw:0});
/* o: {D: the computer's level 0..1.1, mate: your team-mates' level, up: name => 0..5, rnd, gold: play on until somebody scores if it is level,
   men: {a:[you, two midfielders, a defender, the keeper], b} from squad.js: {lv, sp, q:{sho,pas,drb,tkl}}} */
export function match(o={}){const G={D:o.D||0,mate:o.mate??.46,up:o.up||(()=>0),rnd:o.rnd||Math.random,gold:!!o.gold,s:[0,0],sh:[0,0],on:[0,0],poss:[0,0],half:1,clock:HALF,ot:false,over:false,phase:'set',t:0,ev:[],P:[],g:[],me:0,ball:{x:0,y:BR,z:0,vx:0,vy:0,vz:0,ac:0,by:null,last:0,lk:null,lt:0,t:9,to:null,shot:null,held:null},rs:null,first:0};
 for(const t of [0,1])for(let i=0;i<4;i++){const p=man(t,i),m=o.men&&o.men[t?'b':'a'][i];p.lv=m?m.lv:0;p.sp=m?m.sp:1;p.q=m&&m.q||{sho:0,pas:0,drb:0,tkl:0};p.ms=[1.02,.95,.98,1.08][i]+p.lv*.08;G.P.push(p)}
 for(const t of [0,1]){const m=o.men&&o.men[t?'b':'a'][4],L=Math.max(0,(t?lp(.42,1.3,cl(G.D,0,1)):.5)+(m?m.lv:0)),u=cl(L,0,1.2);G.g.push({t,k:8+t,x:0,z:-goalOf(t),vx:0,vz:0,f:t?0:Math.PI,L,rt:lp(.29,.13,u),dsp:lp(2.4,4.2,u),sp:lp(3.4,4.8,u),dv:0,ds:0,dy:1,down:0,hold:0,see:null,cd:0})}
 G.first=G.rnd()<.5?0:1;kickoff(G,G.first);return G}
const lvl=(G,p)=>Math.max(0,(p.t?G.D:G.mate)+(p.lv||0));
const sgn=t=>t?1:-1;                            // which way a team goes
export const inBox=(t,x,z)=>Math.abs(x)<BXW&&(z*-sgn(t))>PL-BOX&&(z*-sgn(t))<=PL;   // the box team t defends
// ---------------------------------------------------------------- stopping and starting again
function dead(G){const B=G.ball;B.by=null;B.to=null;B.shot=null;B.held=null;for(const p of G.P){p.wind=0;p.hold=0;p.sk=0;p.kq=null;p.pr=p.sh=p.con=p.bite=p.hop=p.bw=p.give=p.shw=0;p.mv=null}for(const g of G.g){g.see=null;g.hold=0}}
export function kickoff(G,t){dead(G);const B=G.ball;Object.assign(B,{x:0,y:BR,z:0,vx:0,vy:0,vz:0,ac:0,last:t,t:9,lk:null});
 for(const p of G.P){const [x,z]=HOME[p.i],m=p.t===t;p.x=p.t?-x:x;p.z=-sgn(p.t)*(p.i===0?(m?.55:4.4):z+3);if(m&&p.i===1){p.x=p.t?2.6:-2.6;p.z=-sgn(p.t)*1.2}p.vx=p.vz=0;p.stun=p.down=p.sl=p.cd=0;p.f=p.t?0:Math.PI}
 for(const g of G.g){g.x=0;g.z=-goalOf(g.t)*(1-1.2/PL);g.vx=g.vz=0;g.dv=g.down=0}
 G.phase='set';G.rs={k:'kickoff',t,x:0,z:0,p:G.P[t*4],w:1.5,n:0,near:3};if(t===0)G.me=0;else G.me=0}
// the ball is out, or somebody was brought down: who puts it back in play, and where. k: side, corner, free, pen
function restart(G,k,t,x,z){dead(G);const B=G.ball;const s=sgn(t);G.phase='set';const C=G.P.filter(p=>p.t===t).sort((a,b)=>H(a.x-x,a.z-z)+(a.i===3&&k!=='side'?6:0)+(a.down>0?9:0)-H(b.x-x,b.z-z)-(b.i===3&&k!=='side'?6:0)-(b.down>0?9:0));const p=k==='pen'?G.P[t*4]:C[0];
 G.rs={k,t,x,z,p,w:k==='pen'?2.6:k==='free'?1.7:1.1,n:0,near:k==='side'?3:k==='pen'?4:4.5,s};if(t===0)G.me=p.i;G.ev.push(['restart',k,t]);B.last=t}
// it has been placed and he stands over it
function setStep(G,dt,inp){const R=G.rs,B=G.ball,p=R.p,s=sgn(R.t);R.n+=dt;
 // the ball: carried back to the spot, then still
 if(R.n<.55&&R.k!=='kickoff'){ball(G,dt,true)}else if(!R.put){R.put=1;Object.assign(B,{x:R.x,y:BR,z:R.z,vx:0,vy:0,vz:0,ac:0});}
 // he goes to stand behind it, everybody else to where it makes sense
 const back=R.k==='kickoff'?.55:R.k==='pen'?1.5:.75,tx=goalOf(R.t),ax=R.k==='side'?-Math.sign(R.x):R.k==='corner'?-Math.sign(R.x)*.92:-R.x,az=R.k==='side'?0:R.k==='corner'?-s*.3:tx-R.z,l=H(ax,az)||1;
 for(const q of G.P){let I;q.look=Math.atan2(R.x-q.x,R.z-q.z);if(q===p){const gx=R.x-ax/l*back,gz=R.z-az/l*back;I=go(q,gx,gz,1);if(H(gx-q.x,gz-q.z)<.5)q.look=Math.atan2(R.x-q.x,R.z-q.z)}else if(R.k==='pen'){I=go(q,(q.i-1.6)*3.1+(q.t?.9:0),R.z-s*(R.z*s>0?5.6:-5.6)*1,1);I=go(q,(q.i-1.6)*3.1+(q.t?.9:0),R.z-s*5.8,1)}else I=R.k==='kickoff'?{x:0,z:0}:place(G,q,R.x,R.z,R.t);
  // the other side keeps its distance
  if(q.t!==R.t){const dx=q.x-R.x,dz=q.z-R.z,d=H(dx,dz)||.01;if(d<R.near){I.x=dx/d;I.z=dz/d}}
  bodyMove(G,q,I.x,I.z,VM*.88*q.sp,dt)}
 for(const g of G.g)tend(G,g,dt,R.k==='pen'&&g.t!==R.t);solid(G);
 const there=H(p.x-R.x,p.z-R.z)<back+.55;if(R.n<R.w||p.down>0||(!there&&R.n<8))return;
 if(!there){p.x=R.x-ax/l*back;p.z=R.z-az/l*back}
 if(!R.ready){R.ready=1;R.n0=R.n;G.ev.push(['ready',R.k,R.t]);p.vx=p.vz=0}
 // waiting for the kick: yours, or his after a moment. Nobody waits for ever
 const mine=inp&&p.t===0,wait=R.n-R.n0;p.hold=wait;
 if(R.take){// he steps up to it and hits it: a third of a second from the first stride to the strike
  R.tk??=(G.ev.push(['stepup',p.k,R.kind||'place']),R.k==='pen'?.46:.34);R.tk-=dt;if(R.aim==null)R.aim=Math.atan2(R.x-p.x,R.z-p.z);round(p,R.x,R.z,R.aim,(R.k==='pen'?3.2:2.6)*dt);{const e=Math.atan2(Math.sin(R.aim-p.f),Math.cos(R.aim-p.f));p.f+=cl(e,-10*dt,10*dt);p.look=R.aim}if(R.tk>0)return;const f=R.take;R.take=null;take(G,f);return}
 if(mine&&wait<7)return;if(!mine&&wait<(R.k==='pen'?.7:.35))return;
 if(R.k==='pen'){const g=G.g[1-p.t],e=err(G,p);void g;R.kind='laces';R.aim=Math.atan2(-R.x,goalOf(p.t)-R.z);R.take=()=>shoot(G,p,{x:(G.rnd()<.5?-1:1)*lp(1.0,1.55,cl(lvl(G,p),0,1)),y:G.rnd()<.6?.25:1.2,pw:lp(.55,.82,cl(lvl(G,p),0,1)),off:e.x*.7,offY:e.y*.5});return}
 const o=options(G,p,true)[0]||{q:G.P.find(q=>q.t===p.t&&q!==p),loft:0};R.kind=o.loft?'laces':'place';R.aim=Math.atan2(o.q.x-R.x,o.q.z-R.z);R.take=()=>pass(G,p,o.q,o.loft)}
function take(G,f){const p=G.rs.p,k=G.rs.k;G.phase='live';G.rs=null;G.ball.by=p;p.hold=.2;p.fixed=1;f();p.fixed=0;p.cd=.5;if(G.ball.by===p)G.ball.by=null;p.noTouch=1.1;void k}
// you kick a dead ball by pressing the same buttons
export const canTake=G=>G.phase==='set'&&G.rs&&G.rs.ready&&G.rs.t===0;
// ---------------------------------------------------------------- running: speed is built over a few strides, and a turn costs it. a: where he pushes
function bodyMove(G,p,ax,az,vm,dt){const m=Math.min(1,H(ax,az)),v=H(p.vx,p.vz);
 if(p.sl>0){p.sl-=dt;const g=Math.max(0,1-1.5*dt);p.vx*=g;p.vz*=g}
 else if(p.down>0||p.stun>0){const g=Math.max(0,1-(p.down>0?3.6:5)*dt);p.vx*=g;p.vz*=g}
 else{if(m>.05){const l=H(ax,az);ax=ax/l*m;az=az/l*m}else ax=az=0;const dx=ax*vm-p.vx,dz=az*vm-p.vz;let ux,uz;if(v>.5){ux=p.vx/v;uz=p.vz/v}else{const l=H(dx,dz)||1;ux=dx/l;uz=dz/l}
  const al=dx*ux+dz*uz,sx=dx-al*ux,sz=dz-al*uz,sl=H(sx,sz),a=al>0?1.0+5.6*(1-Math.pow(cl(v/vm,0,1),1.5)):7.4,b=Math.min(sl/dt,9.2);const k=cl(al/dt,-a,a);p.vx+=ux*k*dt;p.vz+=uz*k*dt;if(sl>1e-4){p.vx+=sx/sl*b*dt;p.vz+=sz/sl*b*dt}
  p.ix=ax;p.iz=az;p.lean=lp(p.lean,cl(Math.sign(ux*sz-uz*sx)*b/G_,-.45,.45),Math.min(1,dt*7))}
 p.x+=p.vx*dt;p.z+=p.vz*dt;const u=H(p.vx,p.vz);
 if(!(p.down>0||p.sl>0)){const w=p.kq?p.kq.a:p.wind>0&&p.wa!=null?p.wa:p.look!=null&&u<4.6?p.look:u>.7?Math.atan2(p.vx,p.vz):p.f,e=Math.atan2(Math.sin(w-p.f),Math.cos(w-p.f));p.f+=cl(e,-(p.kq?11:9)*dt,(p.kq?11:9)*dt)}
 p.x=cl(p.x,-PW-1.6,PW+1.6);p.z=cl(p.z,-PL-2.2,PL+2.2);frame(p,.36)}
// nobody runs through a goal
function frame(p,r){for(const s of [-1,1]){const dz=(p.z-s*PL)*s,w=GW/2+r;if(dz>-r&&dz<ND+r&&Math.abs(p.x)<w){const a=w-Math.abs(p.x),b=dz+r;if(a<b){p.x=Math.sign(p.x||1)*w;p.vx*=.2}else{p.z=s*(PL-r);if(p.vz*s>0)p.vz=0}}}}
const go=(p,x,z,v=1)=>{const dx=x-p.x,dz=z-p.z,d=H(dx,dz),k=d<.25?0:Math.min(1,d/2.2)*v;return {x:dx/(d||1)*k,z:dz/(d||1)*k,d}};
// bodies push one another: each by the speed he brings, the one who is set gives less
function solid(G){const A=[...G.P,...G.g];for(let i=0;i<A.length;i++)for(let j=i+1;j<A.length;j++){const a=A[i],b=A[j];if(a.down>0&&b.down>0&&!(a.sl>0||b.sl>0))continue;const dx=b.x-a.x,dz=b.z-a.z,d=H(dx,dz)||.01,low=a.down>0||b.down>0,R=low?.95:.74;if(d>=R)continue;const nx=dx/d,nz=dz/d;
  if(low){const m=a.down>0?b:a,q=m===b?1:-1;if(m.down>0)continue;m.x+=nx*q*(R-d);m.z+=nz*q*(R-d);const v=(m.vx*nx+m.vz*nz)*q;if(v<0){m.vx-=nx*q*v;m.vz-=nz*q*v}continue}
  const ka=a.k>7?.15:.5,kb=b.k>7?.15:.5,s=ka+kb;a.x-=nx*(R-d)*ka/s;a.z-=nz*(R-d)*ka/s;b.x+=nx*(R-d)*kb/s;b.z+=nz*(R-d)*kb/s;const v=(b.vx-a.vx)*nx+(b.vz-a.vz)*nz;if(v<0){a.vx+=nx*v*.55;a.vz+=nz*v*.55;b.vx-=nx*v*.55;b.vz-=nz*v*.55;if(v<-3.4)G.ev.push(['bump',a.k,b.k,-v])}}}
// ---------------------------------------------------------------- the ball: gravity, drag, bend, bounce, the roll of the grass, the frame and the net
function ball(G,dt,idle){const B=G.ball,n=Math.max(1,Math.ceil(dt/.004)),h=dt/n;B.t+=dt;for(let k=0;k<n;k++){const ox=B.x,oy=B.y,oz=B.z,v=H(B.vx,B.vy,B.vz);
  const d=Math.max(0,1-DRAG*v*h);B.vx*=d;B.vy*=d;B.vz*=d;
  if(B.y>BR+.002||B.vy>.05){B.vy-=G_*h;if(B.ac){const l=H(B.vx,B.vz)||1;B.vx+=-B.vz/l*B.ac*h;B.vz+=B.vx/l*B.ac*h}}
  else{const s=H(B.vx,B.vz),g=Math.max(0,1-ROLL*h/Math.max(s,.01));B.vx*=g;B.vz*=g;B.ac=0}
  B.x+=B.vx*h;B.y+=B.vy*h;B.z+=B.vz*h;if(B.y<BR){B.y=BR;if(B.vy<-.9){if(B.vy<-3)G.ev.push(['bounce',-B.vy]);B.vy*=-.58;B.vx*=.82;B.vz*=.82;B.ac*=.4}else B.vy=0}
  if(!idle&&!B.held)for(const g of G.g){if(saves(G,g,oz))return}
  if(!idle&&!B.by&&bodies(G))continue;
  for(const s of [-1,1]){const a=(oz-s*PL)*s,b=(B.z-s*PL)*s,ax=Math.abs(B.x);
   if(a<=0&&b>0){// the goal line, from the field
    const px=ax-GW/2-.05,py=B.y-GH-.05;if(Math.abs(px)<.17&&B.y<GH+.2||ax<GW/2&&Math.abs(py)<.17){// off the woodwork: reflected round the bar he hit
      const bar=Math.abs(px)>=.17,o=bar?py:px*Math.sign(B.x),nx=cl(o/.17,-1,1),nz=-Math.sqrt(Math.max(0,1-nx*nx))*s,vn=(bar?B.vy:B.vx)*nx+B.vz*nz;if(vn<0){B.z=s*(PL-.02);if(bar)B.vy-=1.6*vn*nx;else B.vx-=1.6*vn*nx;B.vz-=1.6*vn*nz}if(!idle)G.ev.push(['post']);B.shot=null;continue}
    if(ax<GW/2&&B.y<GH){if(!idle){goal(G,s<0?0:1);return}B.net=s;continue}
    if(!idle&&B.shot&&ax<GW/2+3)G.ev.push([B.y>=GH&&ax<GW/2+.4?'high':'wide']);if(!idle)B.shot=null}
   else if(B.net===s){// in the net
    const e=.12;if(b>ND-e&&B.vz*s>0){B.z=s*(PL+ND-e);B.vz*=-.06;B.vx*=.4;B.vy*=.5}if(ax>GW/2-e){B.x=Math.sign(B.x)*(GW/2-e);B.vx*=-.08}if(B.y>GH-e-.35*b){B.y=GH-e-.35*b;B.vy=Math.min(0,B.vy)}if(b<.1&&B.vz*s<0){B.vz*=-.1;B.z=s*(PL+.1)}}
   else if(b>0&&b<ND+.1&&ax<GW/2+.1&&B.y<GH){// the outside of the net
    if(Math.abs(ox)>=GW/2+.09){B.x=Math.sign(ox)*(GW/2+.11);B.vx*=-.15;B.vz*=.6}else if((oz-s*PL)*s>=ND+.05){B.z=s*(PL+ND+.12);B.vz*=-.15}else if(oy>=GH-.05){B.y=GH+.1;B.vy=Math.abs(B.vy)*.2}}}
  // behind the goals and the touchlines stand the boards
  if(Math.abs(B.x)>PW+3.4){B.x=Math.sign(B.x)*(PW+3.4);B.vx*=-.4}if(Math.abs(B.z)>PL+4.4){B.z=Math.sign(B.z)*(PL+4.4);B.vz*=-.4}
  if(!idle&&G.phase==='live'&&out(G))return}}
function out(G){const B=G.ball;if(Math.abs(B.z)>PL+BR&&B.net==null){const s=Math.sign(B.z),d=s<0?1:0;/* the side that defends there */G.ev.push(['out','end']);if(B.last===d){const x=Math.sign(B.x||1)*(PW-.25);restart(G,'corner',1-d,x,s*(PL-.25))}else{keeper(G,G.g[d])}return true}
 if(Math.abs(B.x)>PW+BR){G.ev.push(['out','side']);restart(G,'side',1-B.last,Math.sign(B.x)*(PW-.02),cl(B.z,-PL+1,PL-1));return true}return false}
// a goal kick: the keeper has it in his hands and rolls it out
function keeper(G,g){dead(G);const B=G.ball,s=goalOf(g.t)>0?1:-1;g.hold=.01;g.low=0;g.gk=1;B.held=g;B.last=g.t;g.dv=0;g.down=0;void s;G.ev.push(['goalkick',g.t])}
// the ball meets a body it was not meant for: it comes off him
function bodies(G){const B=G.ball,v=H(B.vx,B.vz);if(v<7||B.y>1.78)return false;for(const p of G.P){if(p===B.lk&&B.t<.35||p===B.to&&!B.shot||p.down>0&&B.y>.5)continue;const dx=B.x-p.x,dz=B.z-p.z,d=H(dx,dz);if(d>(B.shot?p.con?.52:.40:.30))continue;const nx=dx/(d||1),nz=dz/(d||1),vn=B.vx*nx+B.vz*nz;if(vn>=0)continue;
  if(!B.shot&&v<13)continue;   // he can take that one down
  B.vx-=1.38*vn*nx;B.vz-=1.38*vn*nz;B.vx*=.6;B.vz*=.6;B.vy=B.vy*.4+v*.05;B.ac=0;if(B.shot)G.ev.push(['block',p.k]);B.shot=null;B.last=p.t;B.lk=p;B.t=.2;B.to=null;return true}return false}
function goal(G,t){G.s[t]++;const B=G.ball,sh=B.shot;B.net=t?1:-1;const p=sh?sh.p:B.lk;G.scorer=p&&p.t===t?p:null;G.own=p&&p.t!==t?p:null;G.ass=G.scorer&&sh&&sh.ass&&sh.ass!==G.scorer&&sh.ass.t===t?sh.ass:null;B.shot=null;B.to=null;G.phase='goal';G.wait=3.6;G.ko=1-t;G.ev.push(['goal',t])}
/* kicking it so that it gets where it is meant to go: the drag and the drop are in the sum. v how hard, (x,y,z) where, ac how much it bends */
export function send(B,x,y,z,v,ac=0){const dx=x-B.x,dz=z-B.z,d=H(dx,dz)||.01,T=(Math.exp(DRAG*d)-1)/(DRAG*v),nx=dx/d,nz=dz/d;B.vx=nx*v;B.vz=nz*v;B.vy=y<.16&&B.y<.3?0:cl((y-B.y)/T+G_/2*T,-v,v);if(ac&&T>.12){B.ac=ac;const k=-ac*T/2;B.vx+=-nz*k;B.vz+=nx*k}else B.ac=0;return T}
const kicked=(G,p)=>{const B=G.ball;B.by=null;p.hold=0;B.lk=p;B.last=p.t;B.t=0;B.net=null};
/* a shot. x along the goal line, y how high, pw how hard (0 to 1), off/offY: what he misses by, bend: metres a second squared */
export function shoot(G,p,{x=0,y=.4,pw=.6,off=0,offY=0,bend=0,v:v_=0}={}){const B=G.ball;if(B.by!==p&&!p.fixed&&!p.first_)return false;const z=goalOf(p.t),v=v_||lp(13,29.5,cl(pw,0,1))*(1+(p.t?0:(p.i===0?G.up('pow'):0)*.022)),tx=x+off,ty=Math.max(.11,y+offY),ass=p.from;kicked(G,p);p.cd=.55;p.go=.45;p.gk=pw>.62?'laces':Math.abs(bend)>1?'curl':'place';const T=send(B,tx,ty,z,v,bend);
 B.shot={p,x:tx,y:ty,T,v,ass};B.to=null;G.sh[p.t]++;if(Math.abs(tx)<GW/2&&ty<GH)G.on[p.t]++;const g=G.g[1-p.t];g.see={t:0,x:tx,y:ty,T};G.ev.push(['shot',p.k,Math.round(v*2.237)]);return true}
// a pass, played to where he will be. loft: over somebody's head
export function pass(G,p,q,loft=0,lead=0){const B=G.ball;if(!q||B.by!==p&&!p.fixed&&B.held!==p&&!p.first_)return false;const v=loft?0:13,ld=.9+lead;let T=.5,x=q.x,z=q.z;for(let i=0;i<5;i++){x=cl(q.x+q.vx*T*ld,-PW+.7,PW-.7);z=cl(q.z+q.vz*T*ld+(lead?sgn(p.t)*lead*2.4:0),-PL+1,PL-1);const d=H(x-B.x,z-B.z);T=loft?.55+d*.032:d/(lp(9.5,14.5,cl(d/22,0,1))*.88)}
 const d=H(x-B.x,z-B.z);kicked(G,p);p.cd=.4;p.go=.35;p.gk=loft?'laces':'place';if(loft){const T_=.55+d*.032,vh=d/T_*(1+DRAG*d*.5);send(B,x,.35,z,vh);B.vy=(.35-B.y)/T_+G_/2*T_}else{send(B,x,.1,z,lp(9.5,14.5,cl(d/22,0,1))*(1+(p.q?p.q.pas||0:0)*.1)*(p.t?lp(.94,1.12,cl(G.D,0,1)):1))}
 void v;B.to=q;B.ass=p;B.t=0;if(p.i!=null&&p.give!==undefined&&(p.vz*sgn(p.t)>1.5||p.i===0))p.give=2.4;G.ev.push(['pass',p.k,q.k,loft]);if(p.t===0&&q.t===0&&q.i!=null&&(p.i===G.me||p.k>7))G.me=q.i;return true}
/* he means to kick it: his leg is on its way for a moment, and then it goes. kind 'place' (the inside of the foot), 'laces' or 'curl'; a: the way he will face */
// he gets round the ball, so that it lies between him and where it is to go
function round(p,x,z,a,m){const gx=x-Math.sin(a)*.44-p.x,gz=z-Math.cos(a)*.44-p.z,l=H(gx,gz);if(l>.03){const k=Math.min(1,m/l);p.x+=gx*k;p.z+=gz*k}}
export function strike(G,p,kind,a,f,t=.13){if(p.kq||G.ball.by!==p||p.down>0||p.stun>0)return false;t+=Math.max(0,Math.abs(Math.atan2(Math.sin(a-p.f),Math.cos(a-p.f)))-1.1)*.085;/* (a ball played behind him: he has to turn first) */p.kq={t,T:t,f,kind,a};G.ev.push(['strike',p.k,kind,t]);return true}
// clearing it, or heading it, upfield
const clear=(G,p,v=15)=>{const B=G.ball,s=sgn(p.t);kicked(G,p);p.cd=.4;p.go=.4;p.gk='laces';const x=cl(p.x*1.4+(p.x>0?4:-4),-PW+1,PW-1);send(B,x,1,cl(p.z+s*18,-PL+4,PL-4),v);B.to=null;G.ev.push(['clear',p.k])};
// ---------------------------------------------------------------- winning it back
/* a standing tackle: his foot goes to the ball. It works when the ball is the first thing in the way, and not when the other man is */
export function tackle(G,p){if(p.cd>0||p.stun>0||p.down>0)return false;const B=G.ball,c=B.by;p.cd=.75;p.jab=.38;p.go=.3;if(!c||c.t===p.t)return false;
 const bx=B.x-p.x,bz=B.z-p.z,d=H(bx,bz),reach=1.10+(p.q.tkl||0)*.5+(p.t||p.i!==G.me?lp(-.05,.10,cl(lvl(G,p),0,1)):lp(.06,-.20,cl(G.D,0,1)))+(p.con?.10:0)-(p.en<.15?.12:0),cx=c.x-p.x,cz=c.z-p.z,u=(cx*bx+cz*bz)/(d*d||1),off=Math.abs(cx*bz-cz*bx)/(d||1);
 const shield=u>0&&u<.92&&off<(c.t?lp(.24,.40,cl(G.D,0,1)):.30)+(c.sh?.26:0);if(d<reach&&!shield&&!(c.sk>0)){const cl_=d<.95;B.by=null;c.stun=.32;c.hold=0;c.wind=0;const l=d||1;if(cl_){win(G,p);B.vx=p.vx*.7+bx/l*1.5;B.vz=p.vz*.7+bz/l*1.5}else{B.vx=bx/l*5+(G.rnd()-.5)*2;B.vz=bz/l*5+(G.rnd()-.5)*2;B.to=null;B.lk=p;B.last=p.t;B.t=.1;c.cd=.5}G.ev.push(['tackle',p.k,c.k]);return true}
 p.stun=(c.sk>0?.8:.5)*(p.con?.6:1);p.cd=1.0;G.ev.push([c.sh&&shield&&d<reach?'held':'missed',p.k,c.k]);return false}
// a slide: further and faster, and if he gets the man before the ball it is a free kick
export function slide(G,p){if(p.cd>0||p.stun>0||p.down>0)return false;const v=Math.max(H(p.vx,p.vz),5.8)+.6;p.vx=Math.sin(p.f)*v;p.vz=Math.cos(p.f)*v;p.sl=.62;p.down=1.35;p.trip=0;p.cd=1.7;p.got=0;p.en=Math.max(0,p.en-.10);G.ev.push(['slide',p.k]);return true}
function slides(G){const B=G.ball;for(const p of G.P){if(!(p.sl>0))continue;const fx=p.x+Math.sin(p.f)*.62,fz=p.z+Math.cos(p.f)*.62;
  if(!p.got&&B.y<(B.by&&B.by.hop>0?.24:.6)&&H(B.x-fx,B.z-fz)<.58&&!B.held&&!(B.by&&B.by.t===p.t)){p.got=1;const c=B.by;B.by=null;if(c){c.stun=.3;c.wind=0;c.cd=.4}B.vx=p.vx*1.05+(G.rnd()-.5)*2;B.vz=p.vz*1.05+(G.rnd()-.5)*2;B.vy=1;B.last=p.t;B.lk=p;B.t=.1;B.to=null;B.shot=null;G.ev.push(['slidewon',p.k])}
  for(const c of G.P){if(c.t===p.t||c.down>0||c.hop>.06)continue;const d=Math.min(H(c.x-fx,c.z-fz),H(c.x-p.x,c.z-p.z));if(d>.5)continue;c.down=2.7;c.trip=1;c.fell=p;const had=B.by===c||B.lk===c&&B.t<.8;c.wind=0;if(B.by===c){B.by=null;B.t=0;B.lk=c}
    if(!p.got){G.ev.push(['foul',p.k,c.k]);const x=cl(c.x,-PW+.6,PW-.6),z=cl(c.z,-PL+.6,PL-.6);if(inBox(p.t,x,z))restart(G,'pen',c.t,0,goalOf(c.t)-sgn(c.t)*SPOT);else restart(G,'free',c.t,x,z);G.foul=p.k;return}void had}}}
// ---------------------------------------------------------------- with the ball: one touch every stride or so
/* what he does with it when a man is in the way. cut: across him. step: he shows one way and leaves the other, and whoever is running at him goes
   with it. roul: round with his back to the man. drag: the sole of his foot, and back where he came from. push: past him into the room behind, or through
   his legs if he is caught with them open. hop: over a slide. A second move straight after the first has to be a different one, and it costs him breath */
export function move(G,p,k,sd){const B=G.ball;if(B.by!==p||p.stun>0||p.down>0||p.kq||B.y>.5)return false;if(p.dk>0){if(k===p.mv&&(sd===p.ms_||k==='push')||p.sk>.12||p.en<.2)return false;p.en-=.16;p.ch++;if(p.ch<4)G.ev.push(['combo',p.k,p.ch+1])}else p.ch=0;
 const s=Math.sin(p.f),c=Math.cos(p.f);let e=null,ed=4.2;for(const q of G.P){if(q.t===p.t||q.down>0&&!(q.sl>0))continue;const d=H(q.x-p.x,q.z-p.z);if(d<ed&&(q.x-p.x)*s+(q.z-p.z)*c>-.4){ed=d;e=q}}
 if(k==='push'&&e&&e.sl>0)k='hop';if(e&&ed>3.7&&!(e.sl>0))e=null;p.mv=k;p.ms_=sd;p.sh=0;p.mt=0;p.dk=2.2-(p.q.drb||0)-(p.t?1.1*cl(G.D,0,1):p.i!==G.me?0:G.up('pace')*.06);
 if(k==='cut'){p.sk=.36;p.vx+=c*sd*3.4-s*.9;p.vz+=-s*sd*3.4-c*.9;p.tt=0}
 else if(k==='step'){p.sk=.16;p.vx+=c*sd*2.1;p.vz+=-s*sd*2.1;p.tt=Math.min(p.tt,.12);// does he buy it? the faster he comes in the harder it is not to, a good one waits, and nobody waits for ever
  if(e&&e.sl<=0&&!(e.t===0&&e.i===G.me&&G.user)){const v=-((e.vx-p.vx)*(e.x-p.x)+(e.vz-p.vz)*(e.z-p.z))/(ed||1);if(cl(v/7,0,1)*.62+p.ch*.30+(p.q.drb||0)*.5+.24>.34+lvl(G,e)*.24){e.bite=.50;e.bs=-sd;e.bx=c;e.bz=-s;e.cd=Math.max(e.cd,.5);G.ev.push(['bought',e.k,p.k])}}}
 else if(k==='roul'){p.sk=.46;p.vx=p.vx*.62+c*sd*2.7;p.vz=p.vz*.62-s*sd*2.7;p.tt=0}
 else if(k==='drag'){p.sk=.34;p.vx=-s*2.2+c*sd*.5;p.vz=-c*2.2-s*sd*.5;B.vx=-s*3.6;B.vz=-c*3.6;p.tt=.26}
 else if(k==='hop'){p.sk=.30;p.hop=.55;p.vx+=s*.8;p.vz+=c*.8;B.vx=p.vx*1.04;B.vz=p.vz*1.04;B.vy=2.75;p.tt=.60}
 else{p.sk=.10;const v=Math.max(H(p.vx,p.vz),3),fr=e&&(e.x-p.x)*s+(e.z-p.z)*c,of=e?Math.abs((e.x-p.x)*c-(e.z-p.z)*s):9;
  if(e&&fr>.3&&fr<2.4&&of<.42){const open=e.jab>0||e.stun>0||e.bite>0||Math.abs(e.vx*c-e.vz*s)>1.7;if(open){e.cd=.8;e.stun=Math.max(e.stun,.3);G.ev.push(['meg',p.k,e.k])}}
  const kv=v+4.3;p.vx+=s*1.5;p.vz+=c*1.5;B.by=null;B.lk=p;B.last=p.t;B.to=p;B.t=0;B.vx=s*kv;B.vz=c*kv;p.run=.9;p.en=Math.max(0,p.en-.05)}
 G.ev.push(['skill',p.k,k,sd]);return true}
// the skill stick: the way he flicks it, from where he is facing
export function flick(G,p,ax,az){const s=Math.sin(p.f),c=Math.cos(p.f),l=H(ax,az)||1,side=(ax*c-az*s)/l,fw=(ax*s+az*c)/l,sd=Math.sign(side)||-(p.ms_||1);return move(G,p,fw>.86?'push':fw>.38?'step':fw>-.38?'cut':fw>-.86?'roul':'drag',sd)}
export const skill=(G,p,ax,az)=>{const s=Math.sin(p.f),c=Math.cos(p.f),side=ax*c-az*s,fw=ax*s+az*c;return move(G,p,Math.abs(side)>.35||fw<.2?'cut':'push',Math.sign(side||(G.rnd()-.5)))};
/* he draws his leg back and does not hit it: whoever was about to block it goes to ground early, and the keeper has set himself for nothing */
export function fakeShot(G,p,sd=0){if(G.ball.by!==p||p.kq)return false;p.wind=0;p.sk=.18;p.mv='fake';p.mt=0;p.en=Math.max(0,p.en-.06);const s=Math.sin(p.f),c=Math.cos(p.f);p.vx=p.vx*.7+c*sd*2.4;p.vz=p.vz*.7-s*sd*2.4;p.tt=0;const g=G.g[1-p.t],d=H(g.x-p.x,g.z-p.z);if(d<13&&!(g.was>0)){g.fk=lp(.55,.25,cl(g.L,0,1));g.was=4}
 for(const e of G.P){if(e.t===p.t||e.down>0||e.t===0&&e.i===G.me&&G.user)continue;const x=e.x-p.x,z=e.z-p.z,q=H(x,z);if(q<3.4&&(x*Math.sin(p.wa??p.f)+z*Math.cos(p.wa??p.f))/q>.55&&lvl(G,e)<1.02){e.bite=.45;e.bs=0;e.cd=Math.max(e.cd,.45)}}G.ev.push(['fake',p.k]);return true}
function win(G,p){const B=G.ball,st=B.last!==p.t||!B.lk||B.lk.t!==p.t;B.by=p;p.hold=0;p.age=0;p.tt=0;p.pt=.18;p.pr=0;p.give=0;p.bite=0;p.sx=p.sz=undefined;p.from=B.ass&&B.ass.t===p.t&&B.ass!==p&&B.lk===B.ass?B.ass:null;B.last=p.t;B.to=null;B.shot=null;B.net=null;B.ac=0;if(p.t===0&&G.me!==p.i)G.me=p.i;G.ev.push([st?'steal':'got',p.k])}
// he keeps his body between the ball and whoever is on him: the better he is, the more of it
function guard(G,p){let e=null,d=2.1;for(const q of G.P){if(q.t===p.t||q.down>0)continue;const h=H(q.x-p.x,q.z-p.z);if(h<d){d=h;e=q}}if(!e||p.sk>0)return [0,0];const k=p.sh?.52+(p.q.drb||0)*.2:(p.t||p.i!==G.me?lp(.10,.34,cl(lvl(G,p),0,1)):.20)+(p.q.drb||0)*.2;return [(p.x-e.x)/(d||1)*k,(p.z-e.z)/(d||1)*k]}
function carry(G,p,dt){const B=G.ball;p.hold+=dt;G.poss[p.t]+=dt;const v=H(p.vx,p.vz),d=H(B.x-p.x,B.z-p.z);p.tt-=dt;
 if(p.tt<=0&&d<1.25&&!p.kq){const T=p.sk>0?.2:lp(.24,.40,cl(v/7,0,1)),ux=v>.5?p.vx/v:Math.sin(p.f),uz=v>.5?p.vz/v:Math.cos(p.f),ld=.40+.040*v*(1-(p.q.drb||0)*.8)*(p.t?lp(1.1,.75,cl(lvl(G,p),0,1)):.95)*(p.sh?.45:p.spr?1.28:1),sh=guard(G,p),tx=p.x+p.vx*T+ux*ld+sh[0],tz=p.z+p.vz*T+uz*ld+sh[1],q=H(tx-B.x,tz-B.z);const sp=q/T+ROLL*T*.5;B.vx=(tx-B.x)/(q||1)*sp;B.vz=(tz-B.z)/(q||1)*sp;if(v<.4&&q<.08)B.vx=B.vz=0;if(B.y<BR+.12)B.vy=0;p.tt=T;p.ft=-p.ft;B.lk=p;if(v>1)p.touch=.16}
 B.y=Math.max(BR,B.y);if(d>1.75){B.by=null;B.t=.2;B.lk=p}}
// ---------------------------------------------------------------- what is on: how clear the way is between two men, and who to give it to
export function lane(G,x,z,q,team,T=.5){let m=1;const qx=q.x+q.vx*T*.8,qz=q.z+q.vz*T*.8,dx=qx-x,dz=qz-z,L=H(dx,dz)||1;for(const e of G.P){if(e.t===team||e.down>0)continue;const ex=e.x+e.vx*.2,ez=e.z+e.vz*.2,u=((ex-x)*dx+(ez-z)*dz)/(L*L);if(u<.06||u>1.08)continue;m=Math.min(m,cl((H(x+dx*u-ex,z+dz*u-ez)-.55-u*.35)/1.9,0,1))}return m}
export const space=(G,x,z,team)=>Math.min(12,...G.P.filter(e=>e.t!==team&&!(e.down>0)).map(e=>H(e.x+e.vx*.3-x,e.z+e.vz*.3-z)));
function options(G,p,calm){const s=sgn(p.t),B=G.ball,O=[];for(const q of G.P){if(q.t!==p.t||q===p||q.down>0)continue;const d=H(q.x-B.x,q.z-B.z);if(d<2.5&&!calm)continue;const l=lane(G,B.x,B.z,q,p.t),op=space(G,q.x,q.z,p.t),up=(q.z-(p.z??B.z))*s,dg=H(q.x,goalOf(p.t)-q.z);let v=l*1.15+cl(op/5,0,1)*.7+cl(up/12,-.6,.8)*.55-Math.abs(d-10)*.012+(dg<11?.45:0);O.push({q,v,loft:0,l,op});if(l<.35&&d>9&&op>2.4)O.push({q,v:v+.55-l,loft:1,l:.6,op})}const ok=p.t?lp(.18,.46,cl(G.D,0,1)):.25;return O.filter(o=>o.l>ok||calm).sort((a,b)=>b.v-a.v)}
// who you mean when you push the stick and press pass
export function mateFor(G,p,ax,az){let b=null,bs=-1e9;const m=H(ax,az),B=G.ball;for(const q of G.P){if(q.t!==p.t||q===p||q.down>0)continue;const dx=q.x-p.x,dz=q.z-p.z,d=H(dx,dz)||1,s=(m>.3?(dx*ax+dz*az)/d/m*3.2:0)+lane(G,B.x,B.z,q,p.t)*1.1+cl(space(G,q.x,q.z,p.t)/5,0,1)*.5-Math.abs(d-9)*.03;if(s>bs){bs=s;b=q}}return b}
const err=(G,p)=>{const g=()=>(G.rnd()+G.rnd()+G.rnd()-1.5)*1.5,e=lp(1.0,.40,cl(lvl(G,p)+(p.q.sho||0)*.5,0,1.1));return {x:g()*e,y:g()*e*.8}};
// where a man belongs when his side has it, and when it does not
function place(G,p,bx,bz,team){const s=sgn(p.t),att=team===p.t,i=p.i,w=Math.sin(G.t*.55+p.k*1.9),B=bz*s;/* how far up the pitch the ball is, for us */let x,u;
 if(att){if(i===0){x=cl(-bx*.32,-3.6,3.6)+w*2.2;u=cl(B+7.5,-2,PL-4.2)}else if(i===3){x=bx*.35+w;u=cl(B-7.5,-PL+4,0)}else{const sd=i===1?-1:1;x=sd*(Math.sign(bx)===sd?lp(8.5,7.2,cl(Math.abs(bx)/9,0,1)):7.6)+w*1.2;u=cl(B+(Math.sign(bx)===sd?2.5:4.5)+w*1.5,-10,PL-5)}}
 else if(i===0){x=bx*.4;u=cl(B+5.5,-9,9)}else if(i===3){x=bx*.45;u=cl(B-5.5,-PL+3.2,-2)}else{const sd=i===1?-1:1;x=sd*4.6+bx*.38;u=cl(B-2.6,-PL+4.5,4)}
 return go(p,cl(x,-PW+1.2,PW-1.2),u*s,.94)}
// how soon he can be on a loose ball
function eta(G,q){if(q.et===G.t)return q.ev;const B=G.ball;let T=.05,r=0;for(let k=0;k<14;k++,T+=.13){const f=Math.max(0,1-T*.10),x=B.x+B.vx*T*f-q.x,z=B.z+B.vz*T*f-q.z,m=(T-.12)*6.2;if(m>0&&x*x+z*z<m*m){r=T;break}}if(!r)r=T+H(B.x-q.x,B.z-q.z)*.05;q.et=G.t;return q.ev=r}
function think(G,p,dt){const B=G.ball,s=sgn(p.t),gz=goalOf(p.t),L=lvl(G,p),c=B.by;p.look=null;
 if(c===p){// with it: away from trouble and towards goal, give it when somebody is better off, shoot when it is on
  let bx=0,bz=s,bv=-1e9;for(let k=-4;k<=4;k++){const a=k*.42,dx=Math.sin(a),dz=Math.cos(a)*s,x=p.x+dx*4,z=p.z+dz*4;let v=Math.cos(a)*1.0-Math.abs(x)*.035;if(Math.abs(x)>PW-1)v-=2.6;if(z*s>PL-1.5)v-=2.6;for(const e of G.P)if(e.t!==p.t&&!(e.down>0)){const u=H(p.x+dx*2.4-e.x-e.vx*.25,p.z+dz*2.4-e.z-e.vz*.25);v-=2.1/Math.max(.55,u)}if((gz-p.z)*s<12)v-=Math.abs(p.x+dx*3)*.11;if(v>bv){bv=v;bx=dx;bz=dz}}
  p.sx=lp(p.sx??bx,bx,Math.min(1,dt*(4+4*L)));p.sz=lp(p.sz??bz,bz,Math.min(1,dt*(4+4*L)));const I={x:p.sx,z:p.sz};p.pt=(p.pt||0)-dt;const near=space(G,p.x,p.z,p.t),dg=H(p.x,gz-p.z),ang=Math.abs(p.x)/Math.max(.6,Math.abs(gz-p.z));
  if(near>3.4)I.x*=1;if(p.pt<=0){p.pt=lp(.42,.14,cl(L,0,1))*(.8+G.rnd()*.4);
   // a shot: how near, how square, and whether anybody stands in it
   if(dg<16.5&&(gz-p.z)*s>.8&&ang<1.7){const g=G.g[1-p.t],q=(dg<7?1.35:dg<10.5?1.0:dg<14?.72:.5)-ang*.32+(near<1.8?-.12:.1)+(g.down>0?.6:0),sd=g.x>.15?-1:g.x<-.15?1:G.rnd()<.5?-1:1,op=[sd,-sd].map(z=>lane(G,B.x,B.z,{x:z*1.35,z:gz,vx:0,vz:0},p.t)),pk=op[0]>=op[1]-.25?sd:-sd,cr=Math.max(...op);if(q*(.45+.55*cr)>.52-L*(p.t?.17:.10)){I.shot={side:pk,dg,near};return I}}
   const O=options(G,p),o=O[0],deep=(p.z*s+PL)<15,mine=cl((dg<12?.5:0)+cl(near/5,0,1)*.9+.62,0,2.2);if(o&&(o.v>(near<lp(2.0,2.9,cl(L,0,1))?.95:near<3.4?1.45:1.72)-L*.08+(p.hold<.35?.35:0)-(p.hold>2.6?.5:0)-(deep&&near<4.5?.45:0))&&(near<(deep?5:3.6)||o.v>mine)){I.pass=o;return I}
   if(deep&&near<1.9&&(!o||o.v<.9)){I.clear=1;return I}
   if(near<1.9&&near>.8&&L>.2&&!(p.dk>0)&&G.rnd()<.2+L*.6)I.skill=1;else if(near<1.5&&L>.15&&!(o&&o.v>1.1))p.shw=.7;if(p.sk<=0&&p.dk>0&&p.ch<1&&near<1.7&&near>.7&&L>.55&&p.en>.5&&G.rnd()<L*.3)I.skill=1}
  I.s=p.en>.3&&!(p.shw>0)&&near>2.2&&dg>9;
  return I}
 if(!c&&!B.held){// nobody's: the man who gets there first goes, on each side
  const T0=q=>eta(G,q);
  const mine=G.P.filter(q=>q.t===p.t&&!(q.down>0)&&!(q.t===0&&q.i===G.me&&G.user));if(B.to===p||!(B.to&&B.to.t===p.t)&&mine.sort((a,b)=>T0(a)-T0(b))[0]===p){const T=T0(p),f=Math.max(0,1-T*.10),I=go(p,cl(B.x+B.vx*T*f,-PW,PW),cl(B.z+B.vz*T*f,-PL,PL));const l=H(I.x,I.z);if(l>.1&&I.d>.5){I.x/=l;I.z/=l}I.s=I.d>2&&p.en>.25;return I}
  return place(G,p,B.x,B.z,B.last)}
 const team=c?c.t:B.held.t,bx=B.x,bz=B.z;
 if(team===p.t){const I=place(G,p,bx,bz,team);if(p.give>0&&c&&(gz-p.z)*s>4){// give and go: he has played it and he keeps running for the return
   const e=G.P.filter(q=>q.t!==p.t).sort((a,b)=>H(a.x-p.x,a.z-p.z)-H(b.x-p.x,b.z-p.z))[0],g=go(p,cl(p.x+(e&&H(e.x-p.x,e.z-p.z)<3?Math.sign(p.x-e.x||1)*2:0),-PW+1.5,PW-1.5),p.z+s*6,1);g.s=1;return g}
  // a run in behind when he looks up
  if(c&&p.i!==3&&(p.i===0||p.z*s>c.z*s-1)&&Math.sin(G.t*.8+p.k*2.3)>.25&&(gz-p.z)*s>5.5){const g=go(p,p.x*.55,gz-s*5,1);I.x=g.x;I.z=g.z;I.s=p.en>.45}if(H(p.vx,p.vz)<2.6)p.look=Math.atan2(bx-p.x,bz-p.z);return I}
 // the other side has it: the nearest closes him down from the goal side, one covers, the rest pick somebody up
 const own=-gz,D_=G.P.filter(q=>q.t===p.t&&!(q.down>0)&&!(q.t===0&&q.i===G.me&&G.user));if(B.held)return place(G,p,bx,bz,team);D_.sort((a,b)=>H(a.x-bx,a.z-bz-s*-1.6)-H(b.x-bx,b.z-bz-s*-1.6));
 if(D_[0]===p){const ld=lp(.12,.36,cl(L,0,1)),x=bx+c.vx*ld,z=bz+c.vz*ld,d=H(x,own-z)||1,q=H(bx-p.x,bz-p.z),fresh_=!(c.dk>0)&&L>.2,gap=q>3.5?1.5:q>1.9?.95:fresh_?lp(.5,.85,cl(L,0,1)):.35,I=go(p,x-x/d*gap,z+(own-z)/d*gap);const l=H(I.x,I.z);if(l>.25&&q>2.4){I.x/=l;I.z/=l}I.s=q>3.4&&p.en>.35;p.look=Math.atan2(bx-p.x,bz-p.z);p.ct=(p.ct??.35)-dt;
   if(q<1.22&&p.ct<=0&&p.cd<=0&&!(c.sk>0)&&(c.dk>0||H(bx-c.x,bz-c.z)>.56||G.rnd()<lp(.06,.028,cl(L,0,1)))){p.ct=lp(1.15,.45,cl(L,0,1))*(.7+G.rnd()*.6);I.tackle=1}else if(q>1.3&&q<2.3&&p.ct<=0&&p.cd<=0&&(own-c.z)*-s>0&&H(c.x,own-c.z)<13&&H(c.x,own-c.z)>8.5&&(c.z-p.z)*-s>.6&&G.rnd()<.012*(1+L))I.slide=1;return I}
 // the second man stands in the way of the run and the shot, a few metres behind the first
 {const d=H(bx,own-bz)||1,r=D_.slice(1),gp=Math.min(d*.45,lp(5.2,3.5,cl(L,0,1))),cx=bx+c.vx*.3-(bx)/d*gp,cz=bz+c.vz*.3+(own-bz)/d*gp;if(d<24&&r.length){const w=r.slice().sort((a,b)=>H(a.x-cx,a.z-cz)-H(b.x-cx,b.z-cz))[0];if(w===p){const I=go(p,cx,cz,1);if(d<13){const l=H(I.x,I.z);if(l>.3){I.x/=l;I.z/=l}}p.look=Math.atan2(bx-p.x,bz-p.z);p.ct=(p.ct??.35)-dt;if(H(bx-p.x,bz-p.z)<1.2&&p.ct<=0&&p.cd<=0){p.ct=lp(1.15,.5,cl(L,0,1))*(.7+G.rnd()*.6);I.tackle=1}return I}D_.splice(D_.indexOf(w),1)}}
 const men=G.P.filter(q=>q.t!==p.t&&q!==c&&!(q.down>0)).sort((a,b)=>(b.z-a.z)*-s),r=D_.slice(1),mk={};const free=new Set(men);for(const q of men){const b=r.filter(d=>!mk[d.k]).sort((a,b)=>H(a.x-q.x,a.z-q.z)-H(b.x-q.x,b.z-q.z))[0];if(b)mk[b.k]=q}void free;const m=mk[p.k];
 if(!m)return place(G,p,bx,bz,team);const d=H(m.x,own-m.z)||1,g=cl(H(m.x-bx,m.z-bz)*.16,.9,3.2),I=go(p,m.x+m.vx*.25-m.x/d*g+(bx-m.x)*.08,m.z+m.vz*.25+(own-m.z)/d*g);if(H(p.vx,p.vz)<3.5)p.look=Math.atan2(bx-p.x,bz-p.z);return I}
// ---------------------------------------------------------------- the keepers
function tend(G,g,dt,pen){const B=G.ball,s=Math.sign(-goalOf(g.t)),z0=s*PL;g.cd=Math.max(0,g.cd-dt);g.was=Math.max(0,(g.was||0)-dt);if(g.fk>0){g.fk-=dt;g.vx*=1-5*dt;g.vz*=1-5*dt;g.x+=g.vx*dt;g.z+=g.vz*dt;if(!g.see&&!(g.hold>0)&&!(g.down>0))return}
 if(g.down>0){g.down-=dt;g.vx*=1-4*dt;g.vz*=1-4*dt;g.x+=g.vx*dt;g.z+=g.vz*dt;if(g.down<=.35)g.dv=Math.max(0,g.dv-dt*3);if(!(g.hold>0))return}
 if(g.hold>0){// it is in his hands: he looks up, then plays it to the man who is freest
  g.hold+=dt;g.dv=Math.max(0,g.dv-dt*3);B.x=g.x+Math.sin(g.f)*.32;B.z=g.z+Math.cos(g.f)*.32;B.y=1.1;B.vx=B.vy=B.vz=0;const w=G.user&&g.t===0?4:1.1+(g.gk?.5:0);const tx=0,tz=z0-s*2.6,dx=tx-g.x,dz=tz-g.z,d=H(dx,dz);g.vx=d>.2?dx/d*Math.min(2.6,d*2):0;g.vz=d>.2?dz/d*Math.min(2.6,d*2):0;if(g.hold<.5)g.vx=g.vz=0;g.x+=g.vx*dt;g.z+=g.vz*dt;turn(g,s>0?Math.PI:0,dt);
  if(g.hold>.9+(g.low||0)&&(g.want||g.hold>w+(g.low||0))){const o=g.want||options(G,{t:g.t,z:g.z,x:g.x},true)[0];release(G,g,o.q,o.loft||(H(o.q.x-g.x,o.q.z-g.z)>15?1:0))}return}
 let tx,tz,sp=g.sp;const bx=B.x,bz=B.z,d=Math.max(.5,H(bx,z0-bz)),t_=g.see;
 if(t_&&!pen||t_&&pen){t_.t+=dt;const dx=t_.x-g.x;if(t_.t>g.rt&&Math.abs(t_.x)<GW/2+.7&&t_.y<GH+.6){// it is on its way: across, and down or up to it
    const need=Math.abs(dx)-.42;g.ds=Math.sign(dx);g.dy=cl(t_.y,.2,2.2);if(need>0&&t_.T-t_.t<.62){g.dv=Math.min(1,Math.max(g.dv,.02)+dt*g.dsp*.82*Math.min(1,need*4));if(g.dv>=Math.min(1,need/1.30)-.02)g.dv=Math.min(g.dv,Math.max(.05,Math.min(1,need/1.30)))}g.vx=cl(dx*8,-1,1)*Math.min(2.5,g.sp*.55);g.x+=g.vx*dt}if(t_.t>t_.T+.12||B.by){g.see=null;if(g.dv>.2){g.down=.95;g.vx=g.ds*1.2}else g.dv=0}g.vz=0;return}
 const loose=!B.by&&!B.shot&&inBox(g.t,bx,bz)&&B.y<2.2&&G.phase==='live'&&g.cd<=0;
 if(loose){const e=Math.min(...G.P.filter(q=>q.t!==g.t&&!(q.down>0)).map(q=>H(q.x-bx,q.z-bz)));if(H(g.x-bx,g.z-bz)<e*.9+.4){tx=bx+B.vx*.2;tz=bz+B.vz*.2;sp*=1.15}}
 if(tx==null){// on the line from the ball to the middle of the goal, further out the nearer and lonelier the man is
  const c=B.by,alone=c&&c.t!==g.t&&d<13&&!G.P.some(q=>q.t===g.t&&!(q.down>0)&&(q.z-c.z)*s>.2&&Math.abs(q.x-c.x)<3.2),o=pen?.15:cl(alone?d*.46:1.0+Math.max(0,14-d)*.10,.7,alone?4.6:2.2);tx=bx/d*o;tz=z0-(z0-bz)/d*-0-s*Math.max(.25,Math.abs(z0-bz)/d*o);if(Math.abs(bx)>GW/2&&(bz-z0)*s>-2.4)tx=Math.sign(bx)*Math.min(1.75,GW/2-.3)}
 const dx=tx-g.x,dz=tz-g.z,l=H(dx,dz),v=Math.min(sp,l*6);g.vx=lp(g.vx,l>.02?dx/l*v:0,Math.min(1,dt*10));g.vz=lp(g.vz,l>.02?dz/l*v:0,Math.min(1,dt*10));g.x+=g.vx*dt;g.z+=g.vz*dt;g.z=s>0?Math.min(g.z,PL-.12):Math.max(g.z,-PL+.12);turn(g,Math.atan2(bx-g.x,bz-g.z),dt);g.dv=Math.max(0,g.dv-dt*3);
 // at his feet: he goes down on the ball if it has got away from the man
 if(G.phase==='live'&&g.cd<=0&&inBox(g.t,B.x,B.z)&&B.y<1.9&&!B.held){const q=H(B.x-g.x,B.z-g.z),c=B.by;if(!c&&!B.shot&&q<.85&&H(B.vx,B.vz)<19||c&&c.t!==g.t&&q<1.0&&!(c.sk>0)&&H(B.x-c.x,B.z-c.z)>.34){if(c){c.cd=.5;c.stun=.25;g.down=.9;g.dv=.4;g.ds=Math.sign(B.x-g.x)||1;g.dy=.2}hold(G,g)}else if(c&&c.t!==g.t&&q<1.05&&c.sk>0)g.cd=.8}}
const turn=(g,w,dt)=>{const e=Math.atan2(Math.sin(w-g.f),Math.cos(w-g.f));g.f+=cl(e,-6*dt,6*dt)};
function hold(G,g){const B=G.ball;B.by=null;B.held=g;B.shot=null;B.to=null;B.last=g.t;g.hold=.01;g.low=g.dv>.2?1.35:0;/* (he has to get up first) */g.see=null;g.gk=0;g.want=null;G.ev.push(['held',g.t])}
function release(G,g,q,loft){const B=G.ball;g.hold=0;g.want=null;g.cd=1.2;g.down=0;B.y=loft?1.8:.35;B.held=g;pass(G,g,q,loft);B.held=null;B.lk=null;B.last=g.t;g.go=.4;g.gk=0;g.out=loft?'kick':'roll'}
export const keeperPass=(G,q,loft)=>{const g=G.g[0];if(!(g.hold>0)||!q)return false;g.want={q,loft};return true};
// can he get something in the way of it, there and then
export function covers(g,x,y){const dx=x-g.x,a=Math.abs(dx),s=Math.sign(dx);if(a<.34&&y<1.95)return 'body';if(a<.62&&y<2.32&&g.dv<.35)return 'hands';if(g.dv>.04&&s===g.ds){const r=.40+g.dv*1.30;if(a<r&&(Math.abs(y-g.dy)<.40||g.dv>.35&&y<g.dy&&y<.7&&a<r-.25))return 'dive'}if(a<.55&&y<.5&&g.dv<.35)return 'feet';return null}
function saves(G,g,oz){const B=G.ball,s=Math.sign(-goalOf(g.t));if(B.by||B.vz*s<1||(oz-g.z)*s>0||(B.z-g.z)*s<0||g.hold>0)return false;if(!B.shot&&!(B.last!==g.t))return false;const c=g.down>0&&g.dv<.1?(Math.abs(B.x-g.x)<.6&&B.y<.5?'body':null):covers(g,B.x,B.y);if(!c)return false;const v=H(B.vx,B.vy,B.vz),sh=B.shot,real=sh&&Math.abs(sh.x)<GW/2&&sh.y<GH;
 const dx=B.x-g.x;if(sh&&real)G.ev.push(['save',c,g.t,Math.round(v*2.237)]);if(g.dv>.2)g.down=1.05;g.see=null;
 if(c==='body'&&v<25||c==='hands'&&v<22||c==='dive'&&v<14){hold(G,g);return true}
 B.shot=null;B.last=g.t;B.lk=null;B.t=.2;B.to=null;B.ac=0;const o=Math.sign(dx)||1,hi=B.y>1.55;B.z=g.z-s*.1;B.vz=hi?s*v*.25:-s*v*(c==='dive'?.10:.24);B.vx=o*v*(c==='dive'?.34:.2)+B.vx*.25;if(c==='dive'&&Math.abs(B.x)>.95&&!hi){B.vx=o*Math.max(7,v*.42);B.vz=s*v*.10}   // round the post
 B.vy=hi?v*.22:Math.max(1,v*.06);if(hi)B.y=Math.max(B.y,2.2);g.cd=.5;return true}
// the computer's choice of move: what the nearest man is doing decides it
function pick(G,p){const s=Math.sin(p.f),c=Math.cos(p.f);let e=null,d=3;for(const q of G.P)if(q.t!==p.t){const h=H(q.x-p.x,q.z-p.z);if(h<d){d=h;e=q}}const L=lvl(G,p),in_=p.x>0?-1:1,wd=in_*c>=0?1:-1;if(!e)return move(G,p,'cut',wd);
 const x=(e.x-p.x)*c-(e.z-p.z)*s,z=(e.x-p.x)*s+(e.z-p.z)*c,v=-((e.vx-p.vx)*(e.x-p.x)+(e.vz-p.vz)*(e.z-p.z))/(d||1),aw=Math.abs(x)>.25?-Math.sign(x):wd;
 if(e.sl>0)return move(G,p,'push',1);if(L>.35&&p.mv!=='step'&&z>.5&&v>2.2)return move(G,p,'step',aw);if(L>.45&&z<.3)return move(G,p,Math.abs(p.x)>8?'drag':'roul',aw);if(L>.3&&z>.6&&(e.jab>0||e.stun>0||e.bite>0)&&space(G,p.x+s*5,p.z+c*5,p.t)>2)return move(G,p,'push',1);return move(G,p,'cut',aw)}
/* shoulder to shoulder: two men leaning on one another for the ball. Weight, breath and who is pushing which way decide it, and it takes a moment.
   A man who shields it loses ground slowly. Nobody goes to ground for it */
function battle(G,dt){const B=G.ball,c=B.by;if(!c||c.sk>0||c.stun>0){return}let e=null,d=.98;for(const q of G.P){if(q.t===c.t||q.down>0||q.stun>0||q.bite>0)continue;const h=H(q.x-c.x,q.z-c.z);if(h<d){d=h;e=q}}
 if(!e){c.pr=Math.max(0,c.pr-dt*1.2);return}const nx=(c.x-e.x)/(d||1),nz=(c.z-e.z)/(d||1),pe=Math.max(0,(e.ix||0)*nx+(e.iz||0)*nz),pc=Math.max(0,-(c.ix||0)*nx-(c.iz||0)*nz),up=q=>q.ms*(.8+.2*q.en),net=(.25+pe*.9)*up(e)-(.12+pc*.8)*up(c);
 e.bw=c.bw=.15;c.bt=e;e.bt=c;c.pr=cl(c.pr+dt*net*(c.sh?.38:1)*1.05,0,2);const j=net*1.5*dt;c.vx+=nx*j;c.vz+=nz*j;
 if(c.pr>1){c.pr=0;c.stun=.31;c.cd=.4;e.cd=Math.max(e.cd,.12);B.by=null;B.lk=c;B.t=.1;B.to=null;B.vx=c.vx*.5-nx*1.6+nz*1.2;B.vz=c.vz*.5-nz*1.6-nx*1.2;G.ev.push(['battle',e.k,c.k])}}
// ---------------------------------------------------------------- one step. inp: your man: {x,z} the way you push, s he sprints, f his body (between the man and the ball, or in the way of him), plus what the buttons did (they call pass, shoot...)
export function step(G,dt,inp=null){if(G.over)return;G.t+=dt;G.user=!!inp;const B=G.ball;
 for(const p of G.P)for(const k of ['stun','cd','down','jab','sk','dk','go','noTouch','touch','bite','hop','bw','give','shw','run'])if(p[k]>0)p[k]=Math.max(0,p[k]-dt);for(const g of G.g)if(g.go>0)g.go-=dt;
 if(G.phase==='goal'){G.wait-=dt;ball(G,dt,true);for(const p of G.P){p.look=null;const c=G.scorer,I=c&&p.t===c.t&&p!==c?go(p,c.x+(p.i-1.5)*1.1,c.z+1.2,.7):p===c?go(p,Math.sign(p.x||1)*(PW-3),p.z*.86,.75):{x:0,z:0};bodyMove(G,p,I.x,I.z,VM*.8,dt)}for(const g of G.g){g.vx*=1-3*dt;g.vz=0;g.x+=g.vx*dt}solid(G);
  if(G.wait<=0){B.net=null;if(G.ot||G.clock<=0&&G.half>=2){if(G.s[0]!==G.s[1]){end(G);return}half(G);return}kickoff(G,G.ko)}return}
 if(G.phase==='set'){setStep(G,dt,inp);if(G.phase==='set'&&!(G.rs&&G.rs.ready&&G.rs.t===0&&inp))G.clock=Math.max(.05,G.clock-dt*.35);return}
 if(G.phase!=='live')return;
 G.clock-=dt;if(G.clock<=0){// the whistle waits while a shot is in the air or somebody is through on goal
  const a=B.shot||B.by&&H(B.x,goalOf(B.by.t)-B.z)<13&&G.clock>-5;if(!a){G.clock=0;if(G.half>=2&&(G.s[0]!==G.s[1]||!G.gold)){end(G);return}half(G);return}}
 for(const p of G.P)if(p.kq){if(B.by!==p){p.kq=null;continue}p.kq.t-=dt;if(Math.abs(Math.atan2(Math.sin(p.kq.a-p.f),Math.cos(p.kq.a-p.f)))>.5&&B.y<.4)round(p,B.x,B.z,p.kq.a,3.4*dt);if(B.y>.38&&p.kq.t<.07)p.kq.t=.07;/* it has to come down to his foot first */if(p.kq.t<=0){const f=p.kq.f;p.kq=null;f();if(G.phase!=='live')return}}
 for(const p of G.P){p.age+=dt;const me=inp&&p.t===0&&p.i===G.me,L=lvl(G,p),I=me?inp:think(G,p,dt),own=B.by===p;if(me)p.look=null;
  p.mt=(p.mt||0)+dt;{const run=me?!!inp.s&&p.en>(p.spr?0:.12)&&H(inp.x,inp.z)>.3:!!I.s&&H(I.x,I.z)>.5;p.spr=(run||p.run>0)&&!(p.kq||p.wind>0)?1:0;p.en=cl(p.en+(p.spr?-dt/5:dt/8.5),0,1);p.sh=own&&!(p.sk>0)&&(me?!!inp.f:p.shw>0)?1:0;p.con=me&&!own&&!!inp.f?1:0;if(p.con&&B.by&&B.by.t!==p.t)p.look=Math.atan2(B.x-p.x,B.z-p.z)}
  if(p.bite>0&&!me){I.x=p.bs?p.bx*p.bs*.8:0;I.z=p.bs?p.bz*p.bs*.8:0;I.tackle=I.slide=0}
  const vm=VM*p.sp*(p.t?lp(.90,1.075,cl(L,0,1.1)):me?1+G.up('pace')*.0*1:.95)*(own?.86+(p.q.drb||0)*.1:1)*(p.wind>0?.55:1)*(p.spr?1.09:1)*(p.sh?.66:p.con?.74:1)*(.94+.06*cl(p.en*4,0,1));bodyMove(G,p,I.x||0,I.z||0,vm,dt);
  if(me)continue;if(I.tackle)tackle(G,p);else if(I.slide)slide(G,p);else if(I.clear)clear(G,p);else if(I.skill)pick(G,p);else if(I.pass){const o=I.pass;if(!p.kq&&!(p.wind>0))strike(G,p,o.loft?'laces':'place',Math.atan2(o.q.x-p.x,o.q.z-p.z),()=>pass(G,p,o.q,o.loft,o.op>4&&!o.loft?.35:0))}else if(I.shot&&!(p.wind>0)&&!p.kq){p.wind=lp(.36,.22,cl(L,0,1));p.ws=I.shot;p.wa=Math.atan2(I.shot.side*1.4-p.x,goalOf(p.t)-p.z);G.ev.push(['strike',p.k,I.shot.dg>12?'laces':I.shot.dg>8?'curl':'place',p.wind])}
  if(p.wind>0){p.wind-=dt;if(B.by!==p)p.wind=0;else if(p.wind<=0){p.wind=0;const w=p.ws,e=err(G,p),pr=w.near<1.6?1.25:1,far=cl((w.dg-6)/10,0,1);shoot(G,p,{x:w.side*lp(1.35,1.62,cl(L,0,1)),y:G.rnd()<.55?.3:1.35,pw:cl(lp(.42,.80,far)+L*.1,.3,.95),off:e.x*pr,offY:Math.abs(e.y)*.5-.1+e.y*.4,bend:far>.35&&G.rnd()<.5?-w.side*3.2:0})}}}
 solid(G);battle(G,dt);for(const p of G.P){p.x=cl(p.x,-PW-1.6,PW+1.6);p.z=cl(p.z,-PL-2.2,PL+2.2)}slides(G);if(G.phase!=='live')return;for(const g of G.g){tend(G,g,dt);if(G.phase!=='live')return}
 if(B.held)return;if(B.by&&(B.by.down>0||B.by.stun>0&&B.by.stun>.3)){B.lk=B.by;B.by=null;B.t=.1}
 if(B.by){carry(G,B.by,dt);if(B.by){const c=B.by;ball(G,dt,false);if(G.phase!=='live')return;if(B.by===c&&B.held)B.by=null;return}}
 ball(G,dt,false);if(G.phase!=='live'||B.held)return;
 // whose foot, chest or head gets to it first
 let bp=null,bd=9;const v=H(B.vx,B.vz);if(B.shot&&B.t>.4&&v<2.5&&B.y<.5)B.shot=null;   // (a shot that has died on the grass is anybody's ball)
 for(const p of G.P){if(p.cd>0&&p!==B.to||p.down>0||p.stun>0||p.noTouch>0&&B.lk===p||p===B.lk&&B.t<.30)continue;const d=H(B.x-p.x,B.z-p.z),rv=H(B.vx-p.vx,B.vz-p.vz),r=B.y>1.3?.62:p===B.to?1.0:p.t!==B.last&&v>9?lp(.52,p.t?.84:.74,cl(lvl(G,p)+(p.q.tkl||0)*.4,0,1)):.82;if(B.shot&&(p.t===B.shot.p.t||B.t<.1))continue;if(p===B.to&&B.y>1.25&&B.vy<0&&!p.want_&&H(p.x,goalOf(p.t)-p.z)>8.5&&space(G,p.x,p.z,p.t)>1.7)continue;/* nobody near him: he lets it drop */if(d<r&&B.y<2.25&&(rv<17||p===B.to))if(d<bd){bd=d;bp=p}}
 if(bp&&!B.shot){const p=bp,me=inp&&p.t===0&&p.i===G.me,dg=H(p.x,goalOf(p.t)-p.z);
  if(p.want_&&G.t-p.want_.t<.55){const w=p.want_;p.want_=null;p.first_=1;p.from=B.lk&&B.lk.t===p.t?B.lk:null;const hd=B.y>1.3;w.f(hd);p.first_=0;p.head=hd?.4:0;return}
  if(B.y>1.3){// a header: at goal if he is close enough, away if he is defending, otherwise down to a team-mate
   p.head=.4;p.hy=B.y;if(dg<8.5&&!me){p.first_=1;const e=err(G,p);p.from=B.lk&&B.lk.t===p.t?B.lk:null;shoot(G,p,{x:(G.g[1-p.t].x>0?-1:1)*1.3,y:.5,pw:.16,off:e.x*1.5,offY:e.y});p.first_=0}else if(inBox(p.t,p.x,p.z)&&!me)clear(G,p,11);else{kicked(G,p);const a=me&&H(inp.x,inp.z)>.3?Math.atan2(inp.x,inp.z):p.f;B.vx=Math.sin(a)*4+p.vx*.6;B.vz=Math.cos(a)*4+p.vz*.6;B.vy=-1;p.cd=.12;B.t=.25;G.ev.push(['head',p.k])}return}
  if(!me&&inBox(p.t,p.x,p.z)&&space(G,p.x,p.z,p.t)<2.2&&G.rnd()<.5){clear(G,p);return}
  const soft=p===B.to?1:0,h=H(B.vx-p.vx,B.vz-p.vz);const ch=B.y>.5;win(G,p);B.vy=ch?-.6:0;if(ch){G.ev.push(['chest',p.k]);p.chest=.4}const k=cl(h*.02*(1-lvl(G,p)*.5)*(soft?.6:1),0,.3);B.vx=p.vx+B.vx*k;B.vz=p.vz+B.vz*k;p.tt=ch?.34:.16}}
function half(G){const g=G.half>=2;if(g){G.ot=true;G.half++;G.clock=HALF;for(const k of G.g){k.dsp*=.9;k.rt+=.03}}else{G.half=2;G.clock=HALF}G.ev.push(['half',G.half]);kickoff(G,g?(G.rnd()<.5?0:1):1-G.first)}
const end=G=>{G.over=true;G.ev.push(['end'])};
// the man to give you when you press switch
export const nearest=G=>{const B=G.ball,x=B.x+(B.by?B.by.vx:B.vx)*.3,z=B.z+(B.by?B.by.vz:B.vz)*.3+1;return G.P.filter(p=>p.t===0&&!(p.down>0)&&p.i!==G.me).sort((a,b)=>H(a.x-x,a.z-z)-H(b.x-x,b.z-z))[0]};
