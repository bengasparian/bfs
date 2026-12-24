// Three on three hockey: the rules, the skating, the puck and both teams' brains, with no graphics (tests/rink_sim.mjs plays whole games on it).
// Metres and seconds, centre ice at 0,0. You (team 0) attack the net at z = -GZ. No dice for who scores: a goalie saves what he can reach in
// the time he has, a check works because of the speed it lands with, a pass is lost because somebody's stick was in the lane.
const H=Math.hypot,cl=(x,a,b)=>Math.max(a,Math.min(b,x)),lp=(a,b,t)=>a+(b-a)*t;
export const RW=13,RL=30.5,RC=8.5,GZ=27.15,GW=1.83,GH=1.22,ND=1.0,PERIOD=75;
const VM=8.7,BLADE=.95;
export const goalOf=t=>t?GZ:-GZ;              // the net a team shoots at
const man=(t,i,x,z)=>({t,i,k:t*3+i,x,z,vx:0,vz:0,f:t?0:Math.PI,stun:0,cd:0,hold:0,lean:0,push:0,down:0,wind:0,go:0,sw:0,en:1,pr:0,sh:0,hx:0});
/* o: {D: the computer's level 0..1.1, mate: your team-mates' level, up: name => 0..5, rnd, men: {a:[you, two mates, goalie], b} from squad.js: {lv, sp}, oppUp: small edge for a strong club} */
export function match(o={}){const G={D:o.D||0,mate:o.mate??lp(.5,.72,cl(o.D||0,0,1)),up:o.up||(()=>0),rnd:o.rnd||Math.random,s:[0,0],sh:[0,0],hits:[0,0],per:1,clock:PERIOD,ot:false,over:false,phase:'face',t:0,ev:[],P:[],me:0,puck:{x:0,y:0,z:0,vx:0,vy:0,vz:0,by:null,last:null,t:0},g:[],tk:0};
 for(const t of [0,1])for(let i=0;i<3;i++){const p=man(t,i,0,0),m=o.men&&o.men[t?'b':'a'][i];p.lv=m?m.lv:0;p.sk=m?m.sp:1;p.ms=[1.02,.96,1.06][i]+p.lv*.08;G.P.push(p)}
 // each goalie keeps the net the other side shoots at. sp: metres a second across, rt: how long before he reads a release, sz: how much he covers
 for(const t of [0,1]){const L=Math.max(0,(t?G.D:.56)+(o.men?o.men[t?'b':'a'][3].lv:0));G.g.push({t,x:0,z:-goalOf(t)-Math.sign(-goalOf(t))*.75,vx:0,down:0,sp:lp(2.7,4.3,cl(L,0,1.1)),rt:lp(.24,.12,cl(L,0,1.1)),sz:lp(.93,1.07,cl(L,0,1.1)),rd:lp(.3,.85,cl(L,0,1.1)),see:null,frz:0})}
 face(G,0,0);return G}
const lvl=(G,p)=>Math.max(0,(p.t?G.D:G.mate)+p.lv);
// a faceoff at one of the dots: the puck drops after a moment nobody can know in advance
export function face(G,x,z){G.phase='face';G.fx=x;G.fz=z;G.wait=1.5+G.rnd()*1.1;G.drop=0;G.early=false;const B=G.puck;Object.assign(B,{x,y:0,z,vx:0,vy:0,vz:0,by:null,last:null,shot:null,to:null,held:null,in:0});G.me=0;
 for(const p of G.P){const s=p.t?-1:1,q=p.i;p.vx=p.vz=0;p.stun=p.down=p.wind=p.go=0;p.cd=0;p.hold=0;p.pr=p.sh=p.hx=p.fk=0;p.rel=null;p.x=cl(q===0?x:x+(q===1?-4.6:4.6),-11.8,11.8);p.z=z+s*(q===0?1.12:3.4);p.f=p.t?0:Math.PI}
 for(const g of G.g){g.x=0;g.vx=0;g.down=0;g.see=null;g.frz=0}}
export function draw(G){if(G.phase!=='face')return;if(!G.drop){G.early=true;return}if(G.won==null)win(G,0)}
function win(G,t){G.won=t;const w=G.rnd()<.5?1:2,m=G.P.find(p=>p.t===t&&p.i===w),B=G.puck;G.phase='live';B.last=t;const d=H(m.x-B.x,m.z-B.z);B.vx=(m.x-B.x)/d*8;B.vz=(m.z-B.z)/d*8;B.to=m;G.ev.push(['draw',t])}
const blade=p=>({x:p.x+Math.sin(p.f)*BLADE,z:p.z+Math.cos(p.f)*BLADE});
const has=(G,t)=>G.puck.by&&G.puck.by.t===t;
// ---------------------------------------------------------------- skating: he keeps the speed he has. Long strides build it, the edges
// turn it (about nine tenths of a g at most), and two blades across stop it
function skate(p,ax,az,vm,dt){const m=Math.min(1,H(ax,az)),v=H(p.vx,p.vz);if(p.stun>0||p.down>0){const g=Math.max(0,1-(p.down>0?2.2:.7)*dt);p.vx*=g;p.vz*=g;p.push=0}
 else if(m<.12){const g=Math.max(0,1-.22*dt-(v>0?.10*dt/Math.max(v,.2):0));p.vx*=g;p.vz*=g;p.push=0;p.lean*=1-Math.min(1,dt*5)}
 else{const dx=ax*vm-p.vx,dz=az*vm-p.vz;let ux,uz;if(v>.6){ux=p.vx/v;uz=p.vz/v}else{const l=H(ax,az);ux=ax/l;uz=az/l}const al=dx*ux+dz*uz,sx=dx-al*ux,sz=dz-al*uz,sl=H(sx,sz);
  const amax=al>0?1.1+5.4*(1-Math.pow(cl(v/vm,0,1),1.4)):7.2,a=cl(al/dt,-amax,amax),b=Math.min(sl/dt,8.8);p.vx+=ux*a*dt;p.vz+=uz*a*dt;if(sl>1e-4){p.vx+=sx/sl*b*dt;p.vz+=sz/sl*b*dt}
  p.push=al>0?cl(al/2.5,0,1):0;const crs=(ux*sz-uz*sx);p.lean=lp(p.lean,cl(Math.sign(crs)*b/9.81,-.6,.6),Math.min(1,dt*7));p.brk=al<-2.5}
 p.x+=p.vx*dt;p.z+=p.vz*dt;
 const w=v>1&&!p.look?Math.atan2(p.vx,p.vz):p.look!=null&&p.look!==false?p.look:m>.12?Math.atan2(ax,az):p.f;if(!(p.stun>0||p.down>0)){let e=Math.atan2(Math.sin(w-p.f),Math.cos(w-p.f));p.f+=cl(e,-7*dt,7*dt)}
 walls(p,.42,.25);nets(p,.42)}
// the boards, rounded in the corners. Gives back how hard he or it went in
export function walls(q,r,e){const ex=RW-r,ez=RL-r,c=RC-r;let hit=0;const cx=Math.abs(q.x)-(RW-RC),cz=Math.abs(q.z)-(RL-RC);
 if(cx>0&&cz>0){const d=H(cx,cz);if(d>c){const nx=-Math.sign(q.x)*cx/d,nz=-Math.sign(q.z)*cz/d,vn=q.vx*nx+q.vz*nz;q.x+=nx*(d-c);q.z+=nz*(d-c);if(vn<0){hit=-vn;q.vx-=(1+e)*vn*nx;q.vz-=(1+e)*vn*nz}}}
 else{if(Math.abs(q.x)>ex){const s=Math.sign(q.x);q.x=s*ex;if(q.vx*s>0){hit=Math.abs(q.vx);q.vx*=-e}}if(Math.abs(q.z)>ez){const s=Math.sign(q.z);q.z=s*ez;if(q.vz*s>0){hit=Math.max(hit,Math.abs(q.vz));q.vz*=-e}}}return hit}
// nobody skates through a goal
function nets(p,r){for(const s of [-1,1]){const z0=s*GZ,dz=(p.z-z0)*s,w=GW/2+r;if(dz>-r&&dz<ND+r&&Math.abs(p.x)<w){const a=w-Math.abs(p.x),b=dz+r,c=ND+r-dz,m=Math.min(a,b,c);if(m===a){p.x=Math.sign(p.x||1)*w;p.vx*=.3}else if(m===b){p.z=z0-s*r;if(p.vz*s>0)p.vz*=-.1}else{p.z=z0+s*(ND+r);if(p.vz*s<0)p.vz*=-.1}}}}
// ---------------------------------------------------------------- the puck
function slide(G,dt){const B=G.puck,n=Math.max(1,Math.ceil(dt/.004)),h=dt/n;B.t+=dt;for(let k=0;k<n;k++){const oz=B.z,ox=B.x;
  if(B.y>.001||B.vy>0){B.vy-=9.81*h;const s=H(B.vx,B.vy,B.vz),d=.0045*s*h;B.vx-=B.vx*d;B.vy-=B.vy*d;B.vz-=B.vz*d;B.y+=B.vy*h;if(B.y<=0){B.y=0;B.vy=B.vy<-1.4?-B.vy*.2:0}}else{const s=H(B.vx,B.vz),g=Math.max(0,1-.75*h/Math.max(s,.01));B.vx*=g;B.vz*=g}
  B.x+=B.vx*h;B.z+=B.vz*h;const w=walls(B,.04,.62);if(w>3)G.ev.push(['boards',w]);
  for(const s of [-1,1]){const z0=s*GZ,a=(oz-z0)*s,b=(B.z-z0)*s,ax=Math.abs(B.x);
   // the goalie: is any of him there when it arrives?
   const g=G.g[s<0?1:0],gz=g.z;if(!B.by&&(oz-gz)*s<0&&(B.z-gz)*s>=0&&B.vz*s>.5&&!g.frz){const c=covers(g,B.x,B.y);if(c){save(G,g,c,s);break}}
   if(a<=0&&b>0){// crossing the goal line from the front
    const px=ax-GW/2-.03;if(B.y<GH+.05&&Math.abs(px)<.055||ax<GW/2&&Math.abs(B.y-GH-.03)<.055){B.z=z0-s*.06;B.vz*=-.55;B.vx+=(px>0?1:-1)*Math.sign(B.x)*2;G.ev.push(['post']);B.shot=null}
    else if(ax<GW/2&&B.y<GH){goal(G,s<0?0:1);return}else if(ax<GW/2+.2&&B.y>GH&&B.y<GH+.4&&B.shot){G.ev.push(['high']);B.shot=null}else if(B.shot&&ax<4){G.ev.push(['wide']);B.shot=null}}
   else if(b>0&&b<ND&&ax<GW/2+.04&&B.y<GH){// the outside of the netting
    if(a>=ND){B.z=z0+s*ND;B.vz*=-.2}else{B.x=Math.sign(ox||1)*(GW/2+.05);B.vx*=-.2}}}}}
export function covers(g,x,y){const dx=Math.abs(x-g.x),z=g.sz,d=g.down;if(dx<.27*z&&(d>.5?y>.0:y>.22+.1*(1-d))&&y<lp(1.62,1.05,d)*z)return 'body';if(d>.5&&dx<.88*z&&y<.38)return 'pad';if(d<=.5&&dx>.06&&dx<.42*z&&y<.8)return 'pad';const side=(x-g.x)*(g.t?1:-1);if(side>0&&dx<.80*z&&y>.5&&y<1.3)return 'glove';if(side<0&&dx<.66*z&&y>.4&&y<1.0)return 'blocker';return null}
function save(G,g,c,s){const B=G.puck,v=H(B.vx,B.vz);const real=B.shot;if(real)G.ev.push(['save',c,g.t,Math.round(v*2.237)]);B.shot=null;B.last=g.t;B.to=null;
 // a glove holds it; so does his body when it comes in soft. Anything else comes back out
 if(c==='glove'||c==='body'&&(v<26||!real)){g.frz=.9;B.x=g.x;B.z=g.z;B.vx=B.vz=B.vy=0;B.y=c==='glove'?.8:.2;B.by=null;B.held=g;return}
 const o=Math.sign(B.x-g.x)||1;B.z=g.z-s*.12;B.vz=-s*v*(c==='pad'?.30:.20);B.vx=B.vx*.3+o*v*(c==='pad'?.26:.20);B.vy=0;B.y=Math.min(B.y,.3)}
function goal(G,t){G.s[t]++;const B=G.puck,by=B.shot;B.vx*=.2;B.vz*=.12;B.vy=0;B.shot=null;B.in=1;G.phase='goal';G.wait=3;G.scorer=by?by.p:null;G.ass=by&&by.ass&&by.ass!==by.p&&by.ass.t===t?by.ass:null;G.ev.push(['goal',t])}
/* a shot: x where along the line, y how high, pw how hard (0 to 1), off: metres it misses by. The goalie sees it leave and reacts from there */
// he swings first: the puck goes when the blade comes through it, a tenth of a second later (a one-timer is met on the way in: now)
export const REL=.10;export function shoot(G,p,o={}){if(G.puck.by!==p||p.rel)return false;if(o.now)return fire(G,p,o);p.rel={t:REL,o};p.go=.5;G.ev.push(['swing',p.k]);return true}
function fire(G,p,{x=0,y=.2,pw=.7,off=0,offY=0}={}){const B=G.puck;if(B.by!==p)return false;const b=blade(p),z=goalOf(p.t),d=H(b.x-x,z-b.z),v=lp(15,38,cl(pw,0,1))*(1+(p.t?0:G.up('shot')*.03)),T=Math.max(.05,d/(v*.97)),tx=x+off,ty=Math.max(.02,y+offY);
 B.by=null;p.hold=0;p.cd=.45;p.go=.5;B.x=b.x;B.z=b.z;B.y=.03;B.vx=(tx-b.x)/T;B.vz=(z-b.z)/T;B.vy=ty<.12?0:(ty-.03)/T+4.905*T;B.t=0;B.last=p.t;B.to=null;B.shot={p,x:tx,y:ty,T,v,d,ass:p.from,wood:0};
 const on=Math.abs(tx)<GW/2&&ty<GH;if(on)G.sh[p.t]++;const g=G.g[1-p.t];g.see={t:0,x:tx,y:ty,T};G.ev.push(['shot',p.k,Math.round(v*2.237),on]);return true}
// a pass, led so that he skates onto it
export function pass(G,p,q,hard=0){const B=G.puck;if(B.by!==p||!q)return false;const b=blade(p);let T=.4;for(let i=0;i<5;i++){const x=q.x+q.vx*T*.9,z=q.z+q.vz*T*.9;T=H(x-b.x,z-b.z)/lp(14,19,hard)}const x=cl(q.x+q.vx*T*.9+Math.sin(q.f)*.5,-12.2,12.2),z=cl(q.z+q.vz*T*.9+Math.cos(q.f)*.5,-29.5,29.5),d=H(x-b.x,z-b.z)||1,v=lp(14,19,hard);
 B.by=null;p.hold=0;p.cd=.4;p.sw=.35;B.x=b.x;B.z=b.z;B.y=0;B.vx=(x-b.x)/d*v;B.vz=(z-b.z)/d*v;B.vy=0;B.t=0;B.last=p.t;B.to=q;B.ass=p;if(p.t===0&&G.me===p.i)G.me=q.i;G.ev.push(['pass',p.k,q.k]);return true}
/* going for the man with the puck. At speed it is a body check: what it does depends on how fast they close. Slow, and it is a poke at the
   puck: it works from in front of him, not from behind */
export function check(G,p,big=0){if(p.cd>0||p.stun>0||p.down>0)return false;const c=G.puck.by;p.cd=big?1.2:.9;p.go=.35;p.jab=.3;if(big){// a hard stride into it: more behind it, and more to pay for if he is not there
  const v=H(p.vx,p.vz)||1;p.vx+=p.vx/v*1.5;p.vz+=p.vz/v*1.5;p.en=Math.max(0,p.en-.12)}if(!c||c.t===p.t){if(big)p.stun=.4;return false}const d=H(c.x-p.x,c.z-p.z);if(d>(big?2.5:2.15)){p.stun=big?.6:.25;return false}
 const ux=(c.x-p.x)/(d||1),uz=(c.z-p.z)/(d||1),cv=(p.vx-c.vx)*ux+(p.vz-c.vz)*uz,own=p.vx*ux+p.vz*uz;
 if(own>2.6&&cv>3.2&&d<(big?2.3:1.9)){// where the two of them are heading: a man who cuts across him at the last moment is not there to be hit
  const T=d/cv,ox=c.x-p.x+(c.vx-p.vx)*T,oz=c.z-p.z+(c.vz-p.vz)*T;if(H(ox,oz)>.80&&c.deke>0||H(ox,oz)>1.25){p.stun=big?.85:.5;p.hx=.4;G.ev.push(['whiff',p.k,c.k]);return false}
  p.vx+=ux*1.2;p.vz+=uz*1.2;const w=2*p.ms/(p.ms+c.ms)*(c.sh>0?.72:1),j=cv*.62*w;c.vx+=ux*j;c.vz+=uz*j;p.vx-=ux*j*.8;p.vz-=uz*j*.8;const hard=cv*w>(big?6.3:7);p.hx=c.hx=.45;p.hs=Math.sign(ux*Math.cos(p.f)-uz*Math.sin(p.f))||1;c.hs=Math.sign(-ux*Math.cos(c.f)+uz*Math.sin(c.f))||1;if(c.sh>0&&!hard&&cv<5.2){c.stun=.15;p.stun=.25;G.hits[p.t]++;G.ev.push(['held',p.k,c.k]);return true}/* he took it on his hip and kept the puck */lose(G,c,ux*j*1.1,uz*j*1.1);if(!hard)c.slam=.5;c.stun=hard?0:.7;c.down=hard?2.5:0;c.cd=1;G.hits[p.t]++;G.ev.push([hard?'crunch':'hit',p.k,c.k,cv]);p.stun=.18;return true}
 const b=blade(c),front=(Math.sin(c.f)*-ux+Math.cos(c.f)*-uz),reach=H(b.x-p.x,b.z-p.z);if(front>(c.sh>0?.45:-.15)&&reach<1.75&&!(c.deke>0)){lose(G,c,-Math.sin(c.f)*2+ux*2.4*(G.rnd()<.5?-1:1),-Math.cos(c.f)*2.5);c.cd=.55;G.ev.push(['poke',p.k,c.k]);return true}
 p.stun=.55;G.ev.push(['missed',p.k]);return false}
function lose(G,c,vx,vz){const B=G.puck,b=blade(c);B.by=null;c.hold=0;c.wind=0;Object.assign(B,{x:b.x,y:0,z:b.z,vx:c.vx*.6+vx,vz:c.vz*.6+vz,vy:0,t:0,last:c.t,to:null})}
// pulling the puck round a man: for a moment his poke finds nothing
/* s: which way (1 his left). A second one the other way straight after the first works, as long as he has the legs. drag: he pulls it back toward
   himself first, which costs speed and beats a man who is reaching */
export const deke=(G,p,s,drag=0)=>{if(p.cd>0||p.stun>0)return false;if(p.dk>0){if(s===p.ds&&!!drag===!!p.drag||p.deke>.10||p.en<.2)return false;p.en-=.15;p.ch=(p.ch||0)+1;G.ev.push(['combo',p.k,p.ch+1])}else p.ch=0;p.drag=drag;if(drag){p.vx*=.72;p.vz*=.72}p.sh=0;p.deke=drag?.46:.38;p.dk=1.3;p.ds=s;const f=p.f;p.vx+=Math.cos(f)*s*2.2;p.vz+=-Math.sin(f)*s*2.2;G.ev.push(['deke',p.k,s]);return true};
// off the ice past him: a soft one over his stick into the space behind, for himself to skate onto. Anybody can get there first
export const chip=(G,p)=>{const B=G.puck;if(B.by!==p||p.stun>0)return false;const b=blade(p),v=H(p.vx,p.vz),fx=Math.sin(p.f),fz=Math.cos(p.f);B.by=null;p.hold=0;p.cd=.38;p.sw=.3;Object.assign(B,{x:b.x,z:b.z,y:.05,vx:fx*(v*1.05+2.6),vz:fz*(v*1.05+2.6),vy:2.3,t:0,last:p.t,to:p});G.ev.push(['chip',p.k]);return true};
// a shot that never leaves his stick. A goalie who believes it goes down early
export const fakeShot=(G,p)=>{if(G.puck.by!==p||p.stun>0||p.fk>0)return false;p.fk=1.6;p.fw=.34;const g=G.g[1-p.t],d=H(p.x-g.x,p.z-g.z);if(d<11&&!(g.was>0)){g.fl=lp(.62,.30,cl(g.rd,0,1));g.was=5}G.ev.push(['fake',p.k]);return true};
export const mateFor=(G,p,ax,az)=>{let b=null,bs=-1e9;for(const q of G.P){if(q.t!==p.t||q===p||q.down>0)continue;const dx=q.x-p.x,dz=q.z-p.z,d=H(dx,dz)||1,s=(H(ax,az)>.3?(dx*ax+dz*az)/d*3:0)+lane(G,p,q)*1.5-Math.abs(d-9)*.04;if(s>bs){bs=s;b=q}}return b};
// how clear the lane between two men is: 0 shut, 1 open
export function lane(G,p,q){let m=1;const dx=q.x-p.x,dz=q.z-p.z,L=H(dx,dz)||1;for(const e of G.P){if(e.t===p.t||e.down>0)continue;const u=((e.x-p.x)*dx+(e.z-p.z)*dz)/(L*L);if(u<.05||u>1.05)continue;m=Math.min(m,cl((H(p.x+dx*u-e.x,p.z+dz*u-e.z)-.7)/1.9,0,1))}return m}
// ---------------------------------------------------------------- the brains
function think(G,p,dt){const B=G.puck,s=p.t?1:-1,gz=goalOf(p.t),L=lvl(G,p),I={x:0,z:0};p.look=null;
 const to=(x,z,v=1)=>{const dx=x-p.x,dz=z-p.z,d=H(dx,dz);const k=d<.4?0:Math.min(1,d/2.4)*v;I.x=dx/(d||1)*k;I.z=dz/(d||1)*k;return d};
 if(B.by===p){// with the puck: up ice through the most open lane, move it when somebody is on him and a team-mate is free, shoot from good ice
  let bx=0,bz=s,bv=-1e9;for(let k=-4;k<=4;k++){const a=k*.36,dx=Math.sin(a),dz=Math.cos(a)*s,x=p.x+dx*4.5,z=p.z+dz*4.5;let v=Math.cos(a)*1.1-Math.abs(x)*.045;if(Math.abs(x)>11.6)v-=2;if(z*s>GZ-2.2)v-=2.4;for(const e of G.P)if(e.t!==p.t&&!(e.down>0)){const u=H(p.x+dx*2.6-e.x-e.vx*.25,p.z+dz*2.6-e.z-e.vz*.25);v-=2.2/Math.max(.5,u)}const dn=Math.abs(gz-p.z);if(dn<11)v-=Math.abs(p.x+dx*3)*.16;if(v>bv){bv=v;bx=dx;bz=dz}}
  if((p.z-gz)*s>-1.6){const q=p.x>=0?1:-1,x=q*4.6-p.x,z=gz-s*5-p.z,l=Math.abs(p.x)<GW/2+.9&&(p.z-gz)*s>.3?0:1;bx=l?x/H(x,z):q;bz=l?z/H(x,z):0}   // behind the net: out round the side of it
  p.sx=lp(p.sx??bx,bx,Math.min(1,dt*(4+4*L)));p.sz=lp(p.sz??bz,bz,Math.min(1,dt*(4+4*L)));I.x=p.sx;I.z=p.sz;p.pt=(p.pt||0)-dt;const dist=H(p.x,gz-p.z),ang=Math.abs(p.x)/Math.max(.5,Math.abs(gz-p.z)),mg=G.g[1-p.t];
  let near=9;for(const e of G.P)if(e.t!==p.t&&!(e.down>0)&&!(e.stun>0))near=Math.min(near,H(e.x-p.x,e.z-p.z));
  if(p.pt<=0){p.pt=lp(.42,.18,cl(L,0,1))*(.8+G.rnd()*.4);
   // a better spot than his own, with a clear lane, or a man on his back
   let q=null,qs=0;for(const m of G.P){if(m.t!==p.t||m===p||m.down>0)continue;const l=lane(G,p,m),dm=H(m.x,gz-m.z),open=Math.min(...G.P.filter(e=>e.t!==p.t).map(e=>H(e.x-m.x,e.z-m.z)));const v=l*1.1+cl(open/5,0,1)*.6+cl((dist-dm)/9,-.7,.9)+(dm<9?Math.abs(m.x-mg.x)*.09:0);if(l>.35&&v>qs){qs=v;q=m}}
   const press=near<2.4;if(q&&(qs>(press?1.15:1.75-L*.1)))I.pass=q;
   if(!I.pass&&near<2.2&&near>1.1&&L>.3&&!(p.dk>0)&&G.rnd()<.25+L*.35)I.deke=G.rnd()<.5?-1:1;else if(!I.pass&&near<1.8&&L>.3)p.shw=.7;if(!I.pass&&!I.deke&&dist<6.5&&L>.55&&!(p.fk>0)&&mg.down<.3&&G.rnd()<L*.22)I.fake=1;
   if(dist<13.5&&ang<1.5&&(p.z-gz)*s<-.6){const q=(dist<6?1.3:dist<9.5?.85:.42)-ang*.3+(near<2?.25:0)+Math.abs(mg.x-p.x*.12)*.5+(p.age<.6?.35:0);if(q>.90-L*.2||p.hold>4&&dist<11){const open=mg.x>.05?-1:mg.x<-.05?1:p.x>0?-1:1;I.shot={side:open,hi:G.rnd()<.5}}}}
  return I}
 const c=B.by,mineP=c&&c.t===p.t,foeP=c&&c.t!==p.t;
 if(!c&&!B.held){// loose: the nearest man on each side goes and gets it, the others hold their ice
  const eta=q=>H(q.x-B.x-B.vx*.35,q.z-B.z-B.vz*.35)+(q.down>0?20:0),f=G.P.filter(q=>q.t===p.t&&!(q.t===0&&q.i===G.me&&G.user)).sort((a,b)=>eta(a)-eta(b));if(B.to===p||f[0]===p&&!(B.to&&B.to.t===p.t)){let T=.1;for(let k=0;k<6;k++)T=H(B.x+B.vx*T-p.x,B.z+B.vz*T-p.z)/7;T=Math.min(T,1.2);to(B.x+B.vx*T,B.z+B.vz*T);if(H(I.x,I.z)>0){const l=H(I.x,I.z);I.x/=l;I.z/=l}return I}}
 if(mineP||!c&&B.last===p.t){// support: one man drives the far side of the net, the other stays high for the pass back
  const o=G.P.filter(q=>q.t===p.t&&q!==c),hi=o.length>1&&(o[0]===p?p.z*s<o[1].z*s:p.z*s<o[0].z*s),cx=c?c.x:B.x,cz=c?c.z:B.z,sd=cx>0?-1:1,w=Math.sin(G.t*.9+p.k*2)*1.3;const z=hi?cl(cz*s-3.5,-GZ+4,13)*s:cl(cz*s+6,-4,GZ-3.4)*s;to((hi?sd*3.6:sd*(Math.abs(z)>18?3.4:7))+w,z,.96);if(Math.abs(p.z)>15&&H(p.vx,p.vz)<3)p.look=Math.atan2(cx-p.x,cz-p.z);return I}
 // defending: the nearest goes at him from the net side, the other two take a man each
 const D_=G.P.filter(q=>q.t===p.t&&!(q.down>0)&&!(q.t===0&&q.i===G.me&&G.user)),tx=c?c.x:B.x,tz=c?c.z:B.z,own=-gz;D_.sort((a,b)=>H(a.x-tx,a.z-tz+(own>0?-1:1)*1.5)-H(b.x-tx,b.z-tz+(own>0?-1:1)*1.5));
 if(D_[0]===p&&c){const lead=lp(.18,.42,cl(L,0,1)),x=c.x+c.vx*lead,z=c.z+c.vz*lead,d=H(x,own-z)||1,gap=H(c.x-p.x,c.z-p.z)>4?1.6:.25;to(x+(0-x)/d*gap,z+(own-z)/d*gap);const l=H(I.x,I.z);if(l>.2){I.x/=l;I.z/=l}const q=H(c.x-p.x,c.z-p.z);p.ct=(p.ct??.3)-dt;if(q<1.75&&p.ct<=0&&p.cd<=0){p.ct=lp(1.25,.55,cl(L,0,1))*(.7+G.rnd()*.6);I.check=true}return I}
 const men=G.P.filter(q=>q.t!==p.t&&q!==c),r=D_.indexOf(p)-1,m=men.length?(men.length>1&&D_.length>2?(H(men[0].x-D_[1].x,men[0].z-D_[1].z)+H(men[1].x-D_[2].x,men[1].z-D_[2].z)<H(men[1].x-D_[1].x,men[1].z-D_[1].z)+H(men[0].x-D_[2].x,men[0].z-D_[2].z)?men[r]:men[1-r]):men[0]):null;
 if(m){const d=H(m.x,own-m.z)||1,g=cl(d*.22,1.1,3.2);to(m.x+m.vx*.3+(0-m.x)/d*g,m.z+m.vz*.3+(own-m.z)/d*g);if(H(p.vx,p.vz)<4)p.look=Math.atan2(tx-p.x,tz-p.z)}return I}
// his goalie: on his angle, square to the puck; once it is shot he has the flight of the puck, less his reaction, to get across
function tend(G,g,dt){const B=G.puck,s=Math.sign(g.z),z0=s*GZ;let want;if(g.frz>0){g.frz-=dt;if(g.frz<=0&&B.held===g){B.held=null;G.ev.push(['frozen']);const x=B.x<0?-6.7:6.7;face(G,x,s*21)}return}
 const px=B.by?blade(B.by).x:B.x,pz=B.by?blade(B.by).z:B.z,d=Math.max(1.2,Math.abs(z0-pz)+.4);want=cl(px*(1.15/d)*1.2,-.72,.72);if((pz-z0)*s>0)want=Math.sign(px)*.72;let sp=g.sp*.72;
 if(g.see){g.see.t+=dt;if(g.see.t>g.rt){want=cl(g.see.x,-1.05,1.05);sp=g.sp;if(g.see.y<.5)g.down=Math.min(1,g.down+dt*7)}else want=g.x;if(g.see.t>g.see.T+.35||B.by)g.see=null}
 else{const c=B.by,rd=c&&c.t!==g.t&&(c.wind>0||c.rel||H(px,z0-pz)<2.8)&&H(px,z0-pz)<10;if(g.was>0)g.was-=dt;if(g.fl>0){g.fl-=dt;g.down=Math.min(1,g.down+dt*8);want=lp(want,g.x,.6)}else g.down=Math.max(0,Math.min(1,g.down+(rd?6.5*g.rd:-2.4)*dt))}
 const v=cl((want-g.x)*9,-sp,sp);g.vx=lp(g.vx,v,Math.min(1,dt*14));g.x+=g.vx*dt}
// ---------------------------------------------------------------- one step. inp: your man: {x,z} the way you push, plus what you pressed
export function step(G,dt,inp=null){if(G.over)return;G.t+=dt;G.user=!!inp;const B=G.puck;
 if(G.phase==='goal'){G.wait-=dt;slide2(G,dt);{const s=G.scorer;for(const p of G.P){let x=0,z=0;p.look=null;if(s&&p.t===s.t&&G.wait<2.6){// the scorer curls away along the boards with his arms up, and the others go to him
   const tx=p===s?(s.x<0?-8.5:8.5):s.x,tz=p===s?goalOf(s.t)*.62:s.z,d=H(tx-p.x,tz-p.z);if(d>(p===s?1:1.7)){const k=p===s?.55:.8;x=(tx-p.x)/d*k;z=(tz-p.z)/d*k}else p.look=Math.atan2(s.x-p.x+(p===s?1e-3:0),s.z-p.z)}skate(p,x,z,VM,dt)}}if(G.wait<=0){B.in=0;if(G.ot||G.per>=3&&G.clock<=0&&G.s[0]!==G.s[1]){G.over=true;G.ev.push(['end']);return}if(G.clock<=0)nextPer(G);else face(G,0,0)}return}
 if(G.phase==='face'){G.wait-=dt;if(!G.drop&&G.wait<=0){G.drop=1;G.won=null;G.dt=0;G.ev.push(['drop'])}if(G.drop){G.dt+=dt;if(G.won==null&&G.dt>(G.early&&inp?.02:inp?lp(.50,.27,cl(G.D,0,1)):.1))win(G,inp?1:G.rnd()<.5+(G.mate-G.D)*.25?0:1)}return}
 if(G.phase!=='live')return;
 G.clock-=dt;if(G.clock<=0&&!(B.shot&&B.t<.8)){G.clock=0;G.ev.push(['horn',G.per]);if(G.per>=3&&G.s[0]!==G.s[1]||G.ot&&G.s[0]!==G.s[1]){G.over=true;G.ev.push(['end']);return}nextPer(G);return}
 for(const p of G.P){for(const k of ['stun','cd','down','go','deke','dk','sw','jab','fk','fw','hx','slam','shw'])if(p[k]>0)p[k]=Math.max(0,p[k]-dt);p.age=(p.age||0)+dt;if(p.rel){p.rel.t-=dt;if(B.by!==p)p.rel=null;else if(p.rel.t<=0){const o=p.rel.o;p.rel=null;fire(G,p,o)}}
  {const u=inp&&p.t===0&&p.i===G.me,run=u?!!inp.s&&p.en>(p.spr?0:.12)&&H(inp.x,inp.z)>.3:0;p.spr=run;p.en=cl(p.en+(run?-dt/4.2:dt/7),0,1);p.sh=B.by===p&&!(p.deke>0)&&(u?!!inp.f:p.shw>0)?1:0;p.lay=u&&B.by!==p&&!!inp.f?1:0}
  const L=lvl(G,p),me=inp&&p.t===0&&p.i===G.me;let vm=VM*p.sk*(p.t?lp(.90,1.0,cl(L,0,1.1)):me?.985+G.up('legs')*.008:.95)*(B.by===p?.935:1)*(p.spr?1.075:1)*(p.sh?.84:1)*(p.lay?.55:1)*(.95+.05*cl(p.en*4,0,1)),I=me?inp:think(G,p,dt);
  if(p.down>0||p.stun>0)I={x:0,z:0};if(p.wind>0&&!me)I={x:I.x*.4,z:I.z*.4};
  if(me)p.look=null;skate(p,I.x,I.z,vm,dt);if(me)continue;
  if(p.rel){/* he is in the middle of it */}else if(I.pass)pass(G,p,I.pass,.4+L*.3);else if(I.deke)deke(G,p,I.deke);else if(I.check)check(G,p);else if(I.fake)fakeShot(G,p);
  else if(I.shot&&!p.wind&&!p.rel){p.wind=lp(.34,.22,cl(L,0,1))-REL;p.ws=I.shot}
  if(p.wind>0){p.wind-=dt;if(B.by!==p)p.wind=0;else if(p.wind<=0){p.wind=0;const w=p.ws,gs=()=>{const u=G.rnd()+G.rnd()+G.rnd()-1.5;return u/.5},e=lp(.40,.15,cl(L,0,1));shoot(G,p,{x:w.side*.66,y:w.hi?1.02:.14,pw:lp(.5,.8,cl(L,0,1)),off:gs()*e,offY:gs()*e*.5})}}}
 // men are solid: they push off one another, each by the speed he brings
 for(let i=0;i<6;i++)for(let j=i+1;j<6;j++){const a=G.P[i],b=G.P[j];if(a.down>0&&b.down>0)continue;const dx=b.x-a.x,dz=b.z-a.z,d=H(dx,dz)||.01,R=a.down>0||b.down>0?1.3:.84;
  if(R>1){if(d<R){const m=a.down>0?b:a,q=m===b?1:-1,nx=dx/d*q,nz=dz/d*q,v=m.vx*nx+m.vz*nz;m.x+=nx*(R-d);m.z+=nz*(R-d);if(v<0){m.vx-=nx*v;m.vz-=nz*v}}continue}   // round a man who is down, never over him
  if(d<R){const k=(R-d)/2,nx=dx/d,nz=dz/d;a.x-=nx*k;a.z-=nz*k;b.x+=nx*k;b.z+=nz*k;const v=(b.vx-a.vx)*nx+(b.vz-a.vz)*nz;if(v<0){a.vx+=nx*v*.55;a.vz+=nz*v*.55;b.vx-=nx*v*.55;b.vz-=nz*v*.55}}}
 if(B.by){const c=B.by;let on=null;for(const e of G.P)if(e.t!==c.t&&!(e.down>0)&&!(e.stun>0)&&H(e.x-c.x,e.z-c.z)<1.02)on=e;if(on){const by=RW-Math.abs(c.x)<1.4||RL-Math.abs(c.z)<1.4;c.bt=on;on.bw=c.bw=.15;c.pr+=dt*(on.ms/c.ms)*(c.sh?.42:1)*(by?1.25:.85)*(c.deke>0?0:1);if(c.pr>.95){c.pr=0;const s=G.t%2<1?1:-1;lose(G,c,(on.x-c.x)*1.6+s*Math.cos(c.f)*1.2,(on.z-c.z)*1.6-s*Math.sin(c.f)*1.2);c.cd=.35;on.cd=Math.max(on.cd,.12);G.ev.push(['battle',on.k,c.k])}}else c.pr=Math.max(0,c.pr-dt*1.4)}
 for(const p of G.P){if(p.bw>0)p.bw-=dt;const w=walls(p,.42,.1);if(p.slam>0&&w>3){p.slam=0;p.down=Math.max(p.down,w>4.5?2.5:0);p.stun=Math.max(p.stun,.8);G.ev.push(['glass',p.k,w])}}   // pushed into the boards, never through them
 for(const g of G.g){tend(G,g,dt);if(G.phase!=='live')return;for(const p of G.P){const dx=p.x-g.x,dz=p.z-g.z,d=H(dx,dz)||.01;if(d<.95){p.x=g.x+dx/d*.95;p.z=g.z+dz/d*.95;const v=(p.vx*dx+p.vz*dz)/d;if(v<0){p.vx-=v*dx/d;p.vz-=v*dz/d}}}}
 if(B.held)return;
 if(B.by){const b=blade(B.by);B.x=b.x;B.z=b.z;B.y=0;B.by.hold+=dt;walls(B,.04,0);const c=B.by;for(const s of [-1,1])if((B.z-s*GZ)*s>-.02&&Math.abs(B.x)<GW/2+.1&&(B.z-s*GZ)*s<ND)B.z=s*GZ-s*.05;
  // he walks into the goalie with it: the goalie falls on it
  const g=G.g[1-c.t];if(H(B.x-g.x,B.z-g.z)<.5&&c.hold>.15){c.hold=0;B.by=null;save(G,g,'body',Math.sign(g.z))}return}
 slide(G,dt);if(G.phase!=='live'||B.held)return;
 // whose stick gets to it. A hard shot goes through; the man it was meant for takes it cleanly
 const v=H(B.vx,B.vz);if(B.y<.5){let bp=null,bd=9;for(const p of G.P){if(p.cd>0||p.down>0||p.stun>0)continue;const b=blade(p),d=Math.min(H(B.x-b.x,B.z-b.z),H(B.x-p.x,B.z-p.z)+.35),rv=H(B.vx-p.vx,B.vz-p.vz);const r=B.to===p?1.25:B.to&&B.to.t===p.t?.6:p.t!==B.last&&v>9?lp(.42,.72,cl(lvl(G,p),0,1))+(p.lay?.35:0):.95;if(B.shot?d<(p.lay?.62:.36)&&B.t>.10&&p.t!==B.last&&B.y<.4:d<r&&rv<24)if(d<bd){bd=d;bp=p}}
  if(bp){if(B.shot){G.ev.push(['block',bp.k]);B.shot=null;B.vx*=-.15;B.vz*=-.2;B.vy=0;B.last=bp.t}else{const st=B.last!==bp.t;B.by=bp;bp.hold=0;bp.age=0;bp.pt=.16;bp.sx=bp.sz=undefined;bp.from=B.to===bp||!st?B.ass&&B.ass.t===bp.t?B.ass:null:null;B.last=bp.t;B.to=null;if(bp.t===0)G.me=bp.i;G.ev.push([st?'steal':'got',bp.k])}}}}
function slide2(G,dt){const B=G.puck;B.vx*=1-3*dt;B.vz*=1-3*dt;B.x+=B.vx*dt;B.z+=B.vz*dt;const s=Math.sign(B.z);if((B.z-s*GZ)*s>ND-.15){B.z=s*(GZ+ND-.15);B.vz=0}B.x=cl(B.x,-GW/2+.06,GW/2-.06);if(B.y>0){B.vy-=9.81*dt;B.y=Math.max(0,B.y+B.vy*dt)}}
function nextPer(G){if(G.per>=3){for(const g of G.g)if(G.ot){g.sp*=.9;g.sz*=.96}   // long overtimes wear a goalie down
  G.ot=true;G.per=4;G.clock=PERIOD*2}else{G.per++;G.clock=PERIOD}face(G,0,0);G.ev.push(['period',G.per])}
export const nearest=G=>{const B=G.puck,x=B.x+(B.by?B.by.vx*.3:B.vx*.3),z=B.z+(B.by?B.by.vz*.3:B.vz*.3);return G.P.filter(p=>p.t===0&&!(p.down>0)&&p.i!==G.me).sort((a,b)=>H(a.x-x,a.z-z)-H(b.x-x,b.z-z))[0]};
