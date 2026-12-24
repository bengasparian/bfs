// A boxing match with no graphics: the footwork, the punches, what they do, the cards and the computer's brain (tests/ring_sim.mjs fights
// thousands of rounds on it). Metres and seconds, the middle of the ring at 0,0. No dice decide a punch: it lands if the glove gets to where the
// chin is at that moment and no glove is in the way, and it hurts by its momentum. The straight right is set to what was measured on Olympic
// boxers (9.14 m/s and 2.9 kg of effective mass: Walilko, Viano and Bir, Br J Sports Med 2005); the other punches are scaled from it.
const H=Math.hypot,cl=(x,a,b)=>Math.max(a,Math.min(b,x)),lp=(a,b,t)=>a+(b-a)*t;
export const HALF=2.72,ROUND=60,REST=4,BODY=.60;      // how far from the middle he can stand, a round and the rest in seconds, how close two men can get
const P0=2.9*9.14;
/* h: which hand (L leads), at: seconds until it lands, rec: seconds to get back, r0-r1: how far apart the two can be, v: the fist (m/s), m: the
   mass behind it (kg), co: breath it costs, path: straight, round (from the side) or up, bd: it goes to the body */
export const PUNCH={
 jab:{h:'L',at:.23,rec:.24,r0:.62,r1:1.16,v:7.6,m:1.45,co:.020,path:'s',n:'jab'},
 cross:{h:'R',at:.32,rec:.36,r0:.68,r1:1.18,v:9.14,m:2.9,co:.044,path:'s',n:'right hand'},
 hook:{h:'L',at:.31,rec:.38,r0:.42,r1:.96,v:8.9,m:3.0,co:.048,path:'r',n:'left hook'},
 upper:{h:'R',at:.35,rec:.42,r0:.36,r1:.90,v:8.7,m:3.2,co:.052,path:'u',n:'uppercut'},
 bodyl:{h:'L',at:.32,rec:.36,r0:.45,r1:1.02,v:8.4,m:3.0,co:.044,path:'r',bd:1,n:'left to the body'},
 bodyr:{h:'R',at:.34,rec:.38,r0:.50,r1:1.04,v:8.4,m:3.0,co:.044,path:'s',bd:1,n:'right to the body'}};
export const SLIP={l:{x:.25,y:-.07,z:.05},r:{x:-.25,y:-.07,z:.05},b:{x:0,y:-.03,z:-.24},d:{x:0,y:-.36,z:.06}},SLT=.46;      // his own frame: x to his left, z ahead
export const man=(i,o={})=>({i,x:i?.62:-.62,z:0,vx:0,vz:0,f:i?-Math.PI/2:Math.PI/2,act:null,q:null,id:0,blk:0,want:0,slip:null,hx:0,hy:0,hz:0,ux:0,uy:0,uz:0,
 sta:1,max:1,head:1,body:1,dz:0,stun:0,cd:0,down:0,up:0,kd:0,rkd:0,last:null,lt:9,gt:9,pa:0,fl:0,hold:0,ds:0,qs:0,cc:0,op:0,pw:o.pw||1,sp:o.sp||1,chin:o.chin||1,eng:o.eng||1,rec:o.rec||1,st:{t:0,l:0,j:0,p:0,b:0,s:0,d:0,e:0,c:0},rd:[]});
/* o: {D: the computer's level 0..1.1, style, a and b: what each man brings {pw, sp, chin, eng}, rounds, rnd, net: the other man is a person somewhere else} */
export function bout(o={}){const G={D:o.D||0,rnd:o.rnd||Math.random,rounds:o.rounds||3,len:o.len||ROUND,rn:1,clock:o.len||ROUND,phase:'intro',wait:2.6,t:0,ev:[],F:[man(0,o.a),man(1,{sp:1+.09*cl((o.D||0)-.4,0,.7),pw:lp(.88,1.08,cl(o.D||0,0,1.1)),...o.b})],over:null,cards:[[],[],[]],net:o.net||null,ai:o.ai||null,style:o.style||STYLES[0],auto:o.auto||null};
 corner(G);return G}
function corner(G){G.cl=null;G.F.forEach((f,i)=>{f.x=i?.95:-.95;f.z=0;f.vx=f.vz=0;f.act=f.q=f.slip=null;f.blk=f.want=0;f.dz=0;f.stun=0;f.rkd=0;f.cd=0;f.f=i?-Math.PI/2:Math.PI/2;f.now={l:0,d:0,t:0,k:0,c:0};f.fl=f.hold=f.ds=f.qs=f.cc=f.op=0;f.gt=9;f.tx=f.x;f.tz=f.z})}
const dist=G=>H(G.F[0].x-G.F[1].x,G.F[0].z-G.F[1].z);
const busy=f=>f.act||f.slip||f.stun>0||f.down>0;
// ---------------------------------------------------------------- what a man can do
/* o.hold: he keeps it loaded (the button stays down), and it goes when he lets go: more behind it, and longer to see it coming. o.beat: thrown as the
   last hand comes home, it follows sooner and with a little more on it, up to three in a row; thrown too early it only follows */
export function throwIt(G,f,k,o={}){if(G.phase!=='fight'||f.down>0||f.stun>.12)return false;if(G.cl){if(G.cl.i!==f.i&&G.t-(G.cl.lt||0)>.07){G.cl.lt=G.t;G.cl.br+=.17*f.pw*(.6+.4*f.sta)}return false}if(!PUNCH[k])return false;
 if(f.slip&&f.slip.t>.12&&(k==='jab'||k==='hook'||k==='cross'||k==='upper')&&f.slip.k==='d')k=PUNCH[k].h==='L'?'bodyl':'bodyr';      // from a crouch it goes downstairs
 if(f.act||f.slip&&f.slip.t<.14){const a=f.act,u=a&&a.hit&&!a.fe?(a.t-a.at)/a.rec:-1;f.q={k,t:.34,hold:o.hold,beat:u>.06&&u<.75};return true}
 const p=PUNCH[k],tired=1+.38*(1-f.sta)**1.5;f.fl=o.beat?Math.min(3,f.fl+1):0;f.act={k,p,t:0,at:p.at*tired/f.sp*(f.fl?.87:1),rec:p.rec*tired/f.sp,id:++f.id,slip:f.slip?f.slip.k:null,aim:null,hit:0,ld:o.hold&&!G.net?1:0,lx:0,pw:1+.05*f.fl};if(f.fl>1)G.ev.push(['flow',f.i,f.fl+1]);f.want=0;f.st.t++;f.now.t++;f.sta=Math.max(0,f.sta-p.co/f.eng);G.ev.push(['throw',f.i,k]);return true}
export function slip(G,f,k){if(G.phase!=='fight'||f.down>0||f.stun>.1||f.slip||f.act&&f.act.t<f.act.at)return false;f.slip={k,t:0};f.act=null;f.want=0;f.sta=Math.max(0,f.sta-.014/f.eng);G.ev.push(['slip',f.i,k]);return true}
// hands up. pa: he put them up on purpose, just now: a straight punch that arrives in the next fifth of a second is knocked aside, not only blocked
export const guard=(f,on,pa=0)=>{const w=on&&!f.act?1:0;if(w&&!f.want){f.gt=0;f.pa=pa}f.want=w};
// a quick step, on the balls of his feet: in, out, or round him
export function dash(G,f,x,z){const l=H(x,z);if(G.phase!=='fight'||G.cl||f.ds>0||f.down>0||f.stun>.1||f.sta<.08||l<.3||f.act&&!f.act.hit)return false;f.ds=.6;f.qs=.17;f.vx=x/l*3.0*f.sp;f.vz=z/l*3.0*f.sp;f.sta=Math.max(0,f.sta-.030/f.eng);G.ev.push(['dash',f.i]);return true}
/* tying him up: arms over his until the referee parts them. It works from close, when his punch is not already on its way; he works a hand free by
   punching. It buys breath and a clear head, and the third in a round is a warning, the ones after that cost a point */
export function clinch(G,f){const o=G.F[1-f.i];if(G.net||G.phase!=='fight'||f.down>0||o.down>0)return false;if(G.cl){if(G.cl.t>.35){part(G,f.i);G.ev.push(['shove',f.i])}return true}if(f.cc>0||f.act&&!f.act.hit||f.slip)return false;f.cc=1;
 if(dist(G)>.98||o.slip||o.act&&!o.act.hit&&!o.act.fe&&o.act.t>o.act.at*.35){f.stun=Math.max(f.stun,.13);G.ev.push(['reachin',f.i]);return false}
 G.cl={i:f.i,t:0,br:0};f.cc=4.5;for(const q of G.F){q.act=q.q=q.slip=null;q.want=0;q.vx*=.3;q.vz*=.3}f.now.c++;G.ev.push(['clinch',f.i,f.now.c]);return true}
function part(G,w=-1){const [A,B]=G.F,dx=B.x-A.x,dz=B.z-A.z,d=H(dx,dz)||1,a=w===1?2.6:w===0?.4:1.7,b=w===0?2.6:w===1?.4:1.7;A.vx=-dx/d*a;A.vz=-dz/d*a;B.vx=dx/d*b;B.vz=dz/d*b;A.qs=B.qs=.22;G.cl=null;if(w>=0)G.F[1-w].stun=Math.max(G.F[1-w].stun,.12)}
function held(G,dt){const C=G.cl,[A,B]=G.F,f=G.F[C.i],o=G.F[1-C.i];C.t+=dt;const dx=B.x-A.x,dz=B.z-A.z,d=H(dx,dz)||1,e=(d-.63)*Math.min(1,dt*9)/2;A.x+=dx/d*e;A.z+=dz/d*e;B.x-=dx/d*e;B.z-=dz/d*e;for(const q of G.F){q.vx*=1-3*dt;q.vz*=1-3*dt;q.sta=Math.min(q.max,q.sta+dt*(q===f?.115:.075)*q.rec);q.dz=Math.max(0,q.dz-dt*(q===f?.42:.1))}
 if(o.i||G.auto&&G.drv0)C.br+=dt*lp(.22,.75,cl(G.D,0,1));if(C.br>=1){part(G,o.i);G.ev.push(['free',o.i])}else if(C.t>2.1){part(G);G.ev.push(['break',f.i,f.now.c]);if(f.now.c>3)G.ev.push(['point',f.i])}}
// up off the canvas: each good try is one; he needs more of them every time he goes down
export const needs=f=>1+f.kd+(f.head<.25?1:0);
export function rise(G,f,ok){if(!(f.down>0)||f.up<0)return;f.up=Math.max(0,f.up+(ok?1:-.5));if(f.up>=needs(f))stand(G,f)}
function stand(G,f){f.down=0;f.up=0;f.dz=0;f.head=Math.max(f.head,.30);f.sta=Math.max(f.sta,.55*f.max);G.ev.push(['rise',f.i,Math.floor(G.count)]);G.phase='ready';G.wait=2.7;G.riser=f.i;G.count=0}
// ---------------------------------------------------------------- feet: he always faces the other man. Boxers step, they do not run
function move(G,f,ax,az,dt){f.ds=Math.max(0,f.ds-dt);if(f.qs>0){f.qs-=dt;ax=az=0}const m=Math.min(1,H(ax,az)),free=f.down>0||f.stun>.15?0:1,o=G.F[1-f.i],fx=Math.sin(f.f),fz=Math.cos(f.f),fw=ax*fx+az*fz,top=(fw>0?1.75:1.45)*(f.act?.45:1)*(f.slip?.4:1)*(f.blk>.5?.72:1)*(.72+.28*f.sta)*f.sp*free,wx=m>.1?ax*top:0,wz=m>.1?az*top:0,dx=wx-f.vx,dz=wz-f.vz,l=H(dx,dz),a=f.qs>0?0:Math.min(l,(m>.1?11:9)*dt);if(l>1e-5){f.vx+=dx/l*a;f.vz+=dz/l*a}
 f.x+=f.vx*dt;f.z+=f.vz*dt;const want=Math.atan2(o.x-f.x,o.z-f.z);if(!(f.down>0)){const e=Math.atan2(Math.sin(want-f.f),Math.cos(want-f.f));const tr=f.act&&!f.act.fe?1.7:f.stun>0?1.3:f.blk>.5?2.7:4.6;f.f+=cl(e,-tr*dt,tr*dt)}
 if(m>.5)f.sta=Math.max(0,f.sta-.010*dt*m/f.eng);
 // the ropes give a little and send him back
 for(const k of ['x','z'])if(Math.abs(f[k])>HALF){const s=Math.sign(f[k]);if(f['v'+k]*s>1.6)G.ev.push(['ropes',f.i]);f[k]=s*HALF;f['v'+k]*=f['v'+k]*s>0?-.25:1}}
// ---------------------------------------------------------------- his head on its neck: slips move it, punches snap it, a spring brings it back
function neck(f,dt){let tx=0,ty=0,tz=0;if(f.slip){const s=SLIP[f.slip.k],u=f.slip.t/SLT,w=u<.17?u/.17:u<.62?1:Math.max(0,1-(u-.62)/.38),e=w*w*(3-2*w);tx=s.x*e;ty=s.y*e;tz=s.z*e}
 const n=Math.max(1,Math.ceil(dt/.006)),h=dt/n;for(let i=0;i<n;i++)for(const [a,b,t] of [['hx','ux',tx],['hy','uy',ty],['hz','uz',tz]]){f[b]+=((t-f[a])*1500-f[b]*62)*h;f[a]+=f[b]*h}}
// where his chin is for the other man's punch: across his line, up, and how much nearer or further it is than standing still
const chin=(f,o)=>({x:-f.hx,y:f.hy,z:f.hz});
/* the punch arrives. Everything is worked out on the man being hit, so online each player's own screen decides what touched him */
export function land(G,a,b,act){const p=act.p,d=dist(G),c=chin(b),aim=act.aim||c,r=d-c.z*(p.bd?.3:1),v=p.v*(.74+.26*a.sta)*a.sp**.5,close=cl((a.vx-b.vx)*Math.sin(a.f)+(a.vz-b.vz)*Math.cos(a.f),-1.5,3);
 // did the glove find him? straight punches miss sideways and over the top, round ones go over a man who ducks, uppercuts miss to the side
 let off=0;if(!p.bd){const dx=c.x-aim.x,dy=c.y-aim.y;off=p.path==='s'?H(dx,dy*.8):p.path==='r'?Math.abs(dy)*.95+Math.max(0,-dy-.2):Math.abs(dx)+(dy<-.15?-.1:0)}else off=b.slip&&b.slip.k==='b'?.10:0;
 if(r>p.r1+.05||off>.175)return {k:'miss',why:off>.175?(b.slip?'slip':'air'):'short',p};
 // what gets there: the glove, or part of it, or a cramped one
 let q=off>.085?lp(1,.38,(off-.085)/.09):1;if(r>p.r1-.06)q*=lp(1,.45,cl((r-p.r1+.06)/.11,0,1));if(r<p.r0)q*=lp(1,.5,cl((p.r0-r)/.22,0,1));
 let E=p.m*Math.max(2,v+close*.8)/P0*a.pw*q*(act.pw||1)*(1+.36*(act.lx||0)/.3);const load=act.slip&&act.slip!=='b'?1.18:1;E*=load;
 const open=b.act&&b.act.t<b.act.at+.10||b.stun>0||b.op>0,ctr=!!open&&!(b.stun>0);if(ctr)E*=1.22;      // he walked onto it: he never braced
 let bl=b.act||b.stun>0||b.slip||p.bd?0:p.path==='s'?.34:p.path==='r'?.26:.10;if(b.blk>.6&&!(b.slip)){bl=p.bd?.42:p.path==='s'?.84:p.path==='r'?.74:.38;if(b.sta<.15)bl*=.6}
 // round the side of him the gloves are in the wrong place
 const ang=Math.abs(Math.atan2(Math.sin(Math.atan2(a.x-b.x,a.z-b.z)-b.f),Math.cos(Math.atan2(a.x-b.x,a.z-b.z)-b.f))),sd=cl((ang-.30)/.55,0,1);bl*=1-.65*sd;const pr=b.pa&&b.want&&b.gt<.19&&p.path==='s'&&!p.bd&&!b.act&&!b.slip&&sd<.5;if(pr)bl=.96;else if(act.lx>0)bl*=1-.22*act.lx/.3;
 const T=E*(1-bl);return {k:bl>.5?'block':bl>.36?'part':q<.62?'glance':'hit',p,E,T,ctr:ctr&&!pr,q,bl,pr,sd,mph:Math.round((v+close*.8)*2.237)}}
// ---------------------------------------------------------------- and what it does to him
export function hurt(G,a,b,R){const p=R.p,s=p.h==='L'?1:-1,n=a.now;if(R.k==='miss'){if(R.why==='slip')b.st.e++;a.sta=Math.max(0,a.sta-p.co*.55/a.eng);return}
 const T=R.T,fx=Math.sin(a.f),fz=Math.cos(a.f);b.vx+=fx*R.E*(R.bl?.62:.85);b.vz+=fz*R.E*(R.bl?.62:.85);
 if(R.k==='block'){if(R.pr){if(a.act)a.act.rec+=.20;a.q=null;a.op=.50;a.sta=Math.max(0,a.sta-.03);b.ev_=1;G.ev.push(['parry',b.i])}b.sta=Math.max(0,b.sta-R.E*.030);b.uz-=R.E*.7}else{a.st.l++;n.l++;if(p.bd)a.st.b++;else if(p.n==='jab')a.st.j++;else a.st.p++;a.st.s=Math.max(a.st.s,R.mph);a.st.d+=T;if(R.ctr)a.st.c++;n.d+=T}
 if(p.bd){b.body=Math.max(0,b.body-T*.052);b.max=.55+.45*b.body;b.sta=Math.max(0,b.sta-T*.055);b.uy-=T*1.3;b.uz+=T*1.1}
 else{b.head=Math.max(0,b.head-T*.042/b.chin);
  // the head moves by the momentum it takes: about 26 kg m/s at the most into six kilos of head and neck
  const dv=T*2.6;if(p.path==='s'){b.uz-=dv;b.uy+=dv*.25}else if(p.path==='r'){b.ux+=s*dv*-1;b.uz-=dv*.25}else{b.uy+=dv*.55;b.uz-=dv*.7}
  b.dz+=T*(R.ctr?1.1:1)}
 if(T>.62&&!p.bd){b.stun=Math.max(b.stun,cl(.10+(T-.62)*.42,0,.55));if(T>.8){b.act=null;b.q=null;b.slip=null}}
 const lim=(1.75+1.35*b.head)*b.chin,fall=!p.bd&&(b.dz>lim&&T>.5)||p.bd&&b.body<.18&&T>.75&&b.sta<.35;
 if(fall&&!(G.net&&b.i))drop(G,b,a,R)}      // (online, each device says when its own man goes down)
export function drop(G,b,a,R){b.down=1;b.kd++;b.rkd++;b.act=b.q=b.slip=null;b.blk=b.want=0;b.up=0;b.stun=0;G.cl=null;if(a.now)a.now.k++;G.phase='count';G.count=0;G.cs=0;G.ev.push(['down',b.i,R.p.n,R]);
 if(b.rkd>=3)stop(G,a.i,'TKO','Three knockdowns in the round')}
function stop(G,w,how,why){if(G.over)return;G.cl=null;G.phase='over';G.over={w,how,why,rn:G.rn,t:Math.round((G.len||ROUND)-G.clock)};G.ev.push(['over',w,how])}
// ---------------------------------------------------------------- the cards: three judges who like slightly different things, ten points to the winner of a round
const JUDGE=[[1,2.2,.05],[.6,3.0,.0],[1.3,1.5,.12]];
export function score(G){const [a,b]=G.F.map(f=>f.now);JUDGE.forEach(([l,d,t],j)=>{const v=x=>x.l*l+x.d*d+x.t*t,x=v(a),y=v(b);let A=10,B=10;if(x>y)B=9;else if(y>x)A=9;A-=b.k+Math.max(0,a.c-3);B-=a.k+Math.max(0,b.c-3);if(b.k&&!a.k&&x<=y&&A===10)A=10;G.cards[j].push([Math.max(6,A),Math.max(6,B)])})}
export const totals=G=>G.cards.map(c=>c.reduce((s,r)=>[s[0]+r[0],s[1]+r[1]],[0,0]));
function decide(G){const T=totals(G),w=[0,1].map(i=>T.filter(t=>t[i]>t[1-i]).length);const W=w[0]>w[1]?0:w[1]>w[0]?1:-1;G.phase='over';G.over={w:W,how:W<0?'Draw':Math.max(...w)===3?'Unanimous decision':w[0]&&w[1]?'Split decision':'Majority decision',cards:T,rn:G.rounds,t:G.len};G.ev.push(['over',W,G.over.how])}
// ---------------------------------------------------------------- the computer. It sees a punch only after its reaction time, and it knows nothing you could not see
export const STYLES=[{k:'box',n:'Boxer',rg:1.10,pace:.75,jab:1.6,pow:.8,bd:.6,mv:1.2,ct:1,gd:.8},{k:'slug',n:'Slugger',rg:.92,pace:.62,jab:.6,pow:1.6,bd:.8,mv:.5,ct:.8,gd:.55},{k:'swarm',n:'Swarmer',rg:.74,pace:1.15,jab:.8,pow:1,bd:1.6,mv:.8,ct:.6,gd:.7},{k:'count',n:'Counter puncher',rg:1.14,pace:.45,jab:1,pow:1.1,bd:.6,mv:1.1,ct:1.9,gd:.95}];
const COMBO=[['jab'],['jab','jab'],['jab','cross'],['jab','cross','hook'],['jab','bodyr'],['jab','jab','cross'],['cross','hook'],['hook','cross'],['bodyl','hook'],['bodyl','bodyr','hook'],['upper','hook'],['jab','cross','bodyl'],['hook','upper','hook'],['bodyr','hook','cross']];
export function brain(G,f,D,S,dt){const o=G.F[1-f.i],r=G.rnd,B=f.br||(f.br={plan:null,i:0,wait:.5,side:r()<.5?1:-1,turn:1,seen:0,gd:0,ret:0}),L=cl(D,0,1.1),d=dist(G),rt=lp(.30,.115,L);
 let ax=0,az=0;const fx=Math.sin(f.f),fz=Math.cos(f.f),lx=fz,lz=-fx;
 // a punch is on its way: see it, then do something about it
 const a=o.act;if(a&&a.t<a.at&&B.seen!==a.id&&a.t>=rt){B.seen=a.id;const left=a.at-a.t,near=d<a.p.r1+.12;if(near&&r()<lp(.34,.92,L)*(.6+.4*f.sta)&&!(f.act&&f.act.t<f.act.at)){const can=left>.10&&f.sta>.12;
   if(can&&r()<lp(.15,.62,L)*S.ct*.8&&!a.p.bd){const k=a.p.path==='r'?'d':a.p.path==='u'?'b':r()<.5?(a.p.h==='L'?'r':'l'):(r()<.5?'d':'l');slip(G,f,k);B.plan=null;B.ret=r()<lp(.25,.95,L)?.20:0}else{guard(f,true,r()<L*.32);B.gd=.34;B.ret=r()<lp(.05,.55,L)*S.ct?.36:0}}}
 if(B.gd>0){B.gd-=dt;if(B.gd<=0)guard(f,false)}
 // the counter, while he is still getting his hand back
 if(B.ret>0){B.ret-=dt;if(B.ret<=0&&!f.act){const near=d<.92;B.plan=near?(r()<.5?['hook','cross']:['upper','hook']):r()<.6?['cross','hook']:['jab','cross'];B.i=0;guard(f,false);B.gd=0}}
 // hurt or tired: hands up, away from him; otherwise his own distance
 const bad=f.dz>.9||f.sta<.22;if(!G.net&&!f.act&&!(f.cc>0)&&(f.dz>1.05||f.sta<.14)&&d<.94&&f.now.c<4&&r()<dt*lp(.6,4.5,L))clinch(G,f);const rg=bad?1.5:B.plan?PUNCH[B.plan[Math.min(B.i,B.plan.length-1)]].r1-.12:S.rg+.12*Math.sin(G.t*.9+f.i),e=d-rg,step=cl(e*4,-1,1);ax+=fx*step;az+=fz*step;
 B.turn-=dt;if(B.turn<=0){B.turn=1+r()*2.2;B.side=r()<.5?1:-1;B.go=r()<.7*S.mv?1:0}const edge=Math.max(Math.abs(f.x),Math.abs(f.z))>HALF-.5;if(L>.45&&!B.plan&&!f.act&&!f.slip&&d<1.3&&!bad&&r()<dt*(L-.35)*1.5){f.act={k:'jab',p:PUNCH.jab,t:0,at:9,rec:0,id:++f.id,fe:.13,aim:null,hit:1};G.ev.push(['feint',f.i]);B.wait=Math.min(B.wait,.20)}if(L>.3&&!(f.ds>0)&&!f.act&&!f.slip&&f.sta>.35&&r()<dt*L*(bad?1.6:edge?1.4:.45)*S.mv){const q=bad?-1:B.plan&&d>1.15?1:0;dash(G,f,q?fx*q:lx*B.side,q?fz*q:lz*B.side)}const cr=(edge?1:.55)*(B.go||edge?1:0)*S.mv;if(edge&&B.turn>.4){const c=-(f.x*lx+f.z*lz);B.side=Math.sign(c)||1}ax+=lx*B.side*cr;az+=lz*B.side*cr;
 // attack: a combination when he is in range and has the breath for it, more often at the higher levels; on a man in trouble he pours it on
 if(!B.plan){B.wait-=dt*(o.dz>1||o.stun>0?2.6:1)*(o.down>0?0:1);if(B.wait<=0&&!bad&&d<1.55){const hi=o.blk>.5||o.want,W=COMBO.map(c=>{let w=c.length===1?1.3:c.length===2?1.1:lp(.4,1.2,L);const n0=PUNCH[c[0]];if(c[0]==='jab')w*=S.jab*(d>.95?1.5:.7);else w*=S.pow*(d<1.0?1.3:.5);if(c.some(k=>PUNCH[k].bd))w*=S.bd*(hi?lp(1,2.4,L):1);if(hi&&c[0]==='upper')w*=lp(1,2,L);if(c.length>f.sta*5)w*=.2;return w});let x=r()*W.reduce((p,q)=>p+q,0),k=0;while((x-=W[k])>0&&k<W.length-1)k++;B.plan=COMBO[k];B.i=0;B.tm=1.1}
   else if(B.wait<=0&&bad)B.wait=.5}
 else{B.tm-=dt;const k=B.plan[B.i],p=PUNCH[k];if(B.tm<=0||f.stun>.15){B.plan=null;B.wait=lp(.5,.15,L)}
  else if(!f.act&&!f.slip&&d<p.r1+(r()<.02?.05:-.02)&&d>p.r0-.14){if(!(o.act&&!o.act.fe&&o.act.k===k&&o.act.t<.17)/* (two men do not throw the same punch in the same instant) */&&throwIt(G,f,k,{beat:B.i>0&&r()<.15+L*.6,hold:!G.net&&PUNCH[k].m>2&&B.i===B.plan.length-1&&r()<L*(o.blk>.5||o.stun>0?.45:.12)&&(f.hold=.10+r()*.18)>0})){B.i++;B.tm=.8;if(B.i>=B.plan.length){B.plan=null;B.wait=lp(1.45,.30,L)*(.6+r()*.9)/S.pace*(1.5-.5*f.sta)}}}}
 if(!B.plan&&!f.act&&!(B.gd>0)&&d<1.25&&(bad||r()<dt*lp(1.6,7,L)*S.gd)){guard(f,true);B.gd=.35+r()*.6}
 const m=H(ax,az);return m>1?{x:ax/m,z:az/m}:{x:ax,z:az}}
// ---------------------------------------------------------------- one step. inp: your stick in the ring's own directions {x,z}; null: the computer drives you too
export function step(G,dt,inp){G.t+=dt;
 if(G.phase==='intro'||G.phase==='rest'){G.wait-=dt;if(G.phase==='rest')for(const f of G.F)if(!G.net||!f.i){f.sta=Math.min(f.max,f.sta+dt*.20*f.rec);f.head=Math.min(1,f.head+dt*.018*f.rec);f.body=Math.min(1,f.body+dt*.010)}for(const f of G.F)neck(f,dt);if(G.wait<=0&&!G.hold){G.phase='fight';G.clock=G.len;G.ev.push(['bell',G.rn])}return}
 if(G.phase==='over'){for(const f of G.F)neck(f,dt);const f=G.F.find(q=>q.down>0),o=f&&G.F[1-f.i];if(o&&!(o.down>0)&&!(G.net&&o.i)){const x=Math.sign(o.x-f.x||1)*2.1-o.x,z=Math.sign(o.z-f.z||1)*2.1-o.z,l=H(x,z);move(G,o,l>.15?x/l:0,l>.15?z/l:0,dt)}return}
 if(G.phase==='count'){if(G.count===0)G.cs=0;G.count+=dt;const f=G.F.find(q=>q.down>0);const o=f&&G.F[1-f.i];for(const q of G.F)neck(q,dt);if(!f){G.phase='fight';return}
  if(o){const cx=Math.sign(o.x-f.x||1)*2.1,cz=Math.sign(o.z-f.z||1)*2.1,x=cx-o.x,z=cz-o.z,l=H(x,z);o.act=o.slip=o.q=null;o.blk*=.9;move(G,o,l>.15?x/l:0,l>.15?z/l:0,dt)}
  f.vx*=.9;f.vz*=.9;const s=Math.floor(G.count);if(s!==G.cs){G.cs=s;G.ev.push(['count',s]);if(!G.net||!f.i){if(f.i||inp===null){const at=2.6+f.kd*1.5+(1-f.head)*5.2-(f.i?G.D*1.6:1)-(1.3*(f.chin-1));if(s>=at&&s<10)stand(G,f)}}}
  if(G.count>=10&&f.down>0&&(!G.net||!f.i)){G.ev.push(['out',f.i]);stop(G,1-f.i,'KO',`Counted out in round ${G.rn}`)}return}
 // he is up: the referee looks at him, then waves them on
 if(G.phase==='ready'){G.wait-=dt;const f=G.F[G.riser],o=G.F[1-G.riser];for(const q of G.F)neck(q,dt);if(!(G.net&&o.i)){const l=H(o.x-f.x,o.z-f.z)||1,k=l<1.5?1:0,x=(o.x-f.x)/l,z=(o.z-f.z)/l,w=Math.max(Math.abs(o.x),Math.abs(o.z))>HALF-.1?.8:0;move(G,o,(x+w*(f.x>o.x?1:-1)*Math.abs(z))*k,(z+w*(f.z>o.z?1:-1)*Math.abs(x))*k,dt)}const e=Math.atan2(o.x-f.x,o.z-f.z),k=Math.atan2(Math.sin(e-f.f),Math.cos(e-f.f));f.f+=cl(k,-3*dt,3*dt);if(G.wait<=0){G.phase='fight';G.ev.push(['box'])}return}
 // the fight
 G.clock-=dt;const [A,B]=G.F;G.drv0=inp===null;for(const f of G.F){f.gt+=dt;f.cc=Math.max(0,f.cc-dt);f.op=Math.max(0,f.op-dt)}
 if(G.cl){held(G,dt);for(const f of G.F){neck(f,dt);f.blk=Math.max(0,f.blk-dt*6);const o=G.F[1-f.i],e=Math.atan2(o.x-f.x,o.z-f.z),k=Math.atan2(Math.sin(e-f.f),Math.cos(e-f.f));f.f+=cl(k,-5*dt,5*dt);f.x=cl(f.x+f.vx*dt,-HALF,HALF);f.z=cl(f.z+f.vz*dt,-HALF,HALF)}if(G.clock<=0){G.cl=null;endRound(G)}return}
 const M=[inp===null?brain(G,A,G.auto?G.auto.D:.6,G.auto?G.auto.S:STYLES[0],dt):inp||{x:0,z:0},G.net?null:brain(G,B,G.D,G.style,dt)];
 for(const f of G.F){const i=f.i,far=G.net&&i;
  if(!far){move(G,f,M[i].x,M[i].z,dt);if(f.q){f.q.t-=dt;if(f.q.t<=0)f.q=null}
   f.stun=Math.max(0,f.stun-dt);f.dz=Math.max(0,f.dz-dt*.30*f.rec);f.lt+=dt;const w=f.want&&!f.act&&!f.slip&&!(f.stun>.15)?1:0;f.blk+=cl(w-f.blk,-dt*8,dt*9);
   const rg=(f.act?0:f.blk>.5?.055:.105)*f.rec*(1-.35*Math.min(1,H(f.vx,f.vz)));f.sta=Math.min(f.max,f.sta+rg*dt)}
  else{f.tx=(f.tx??f.x)+f.vx*dt;f.tz=(f.tz??f.z)+f.vz*dt;const k=1-Math.exp(-dt*16);f.x+=(f.tx-f.x)*k;f.z+=(f.tz-f.z)*k;const e=Math.atan2(G.F[0].x-f.x,G.F[0].z-f.z);f.f=e}
  if(f.slip){f.slip.t+=dt;if(f.slip.t>=SLT)f.slip=null}neck(f,dt);
  const a=f.act;if(a&&a.fe){a.t+=dt;if(a.t>a.fe)f.act=null}else if(a){const o=G.F[1-i];if(a.ld&&!a.hit){if(f.hold>0&&a.lx<.3&&a.t>=a.at*.40){a.lx+=dt;a.t-=dt;f.sta=Math.max(0,f.sta-dt*.10)}if(f.hold<9)f.hold=Math.max(0,f.hold-dt)}a.t+=dt;if(!a.aim&&a.t>=a.at*.52)a.aim=chin(o);      // from here the glove is committed to a spot
   if(!a.hit&&a.t>=a.at){a.hit=1;if(far){/* his punch: judged here, on the man it is aimed at */const R=land(G,f,o,a);hurt(G,f,o,R);G.ev.push(['hit',i,a.k,R]);if(G.net.tell)G.net.tell(a.id,R)}
    else{if(!G.net){const R=land(G,f,o,a);hurt(G,f,o,R);G.ev.push(['hit',i,a.k,R])}}f.last=a.k;f.lt=0}
   const chain=f.q&&PUNCH[f.q.k].h!==a.p.h?.42:.80;if(f.act===a){if(f.q&&a.hit&&a.t>=a.at+a.rec*chain){const {k,beat,hold}=f.q;f.q=null;f.act=null;throwIt(G,f,k,{beat,hold})}else if(a.t>=a.at+a.rec)f.act=null}}
  else if(f.q&&!f.slip&&!far){const {k,hold}=f.q;f.q=null;throwIt(G,f,k,{hold})}
  if(G.phase!=='fight')break}
 // two bodies cannot be in one place
 const dx=B.x-A.x,dz=B.z-A.z,d=H(dx,dz)||.01;if(d<BODY){const k=(BODY-d)/2,nx=dx/d,nz=dz/d;A.x-=nx*k*(G.net?0:1)+nx*(G.net?2*k:0);A.z-=nz*k*(G.net?0:1)+nz*(G.net?2*k:0);if(!G.net){B.x+=nx*k;B.z+=nz*k}const v=(B.vx-A.vx)*nx+(B.vz-A.vz)*nz;if(v<0){A.vx+=nx*v*.5;A.vz+=nz*v*.5;B.vx-=nx*v*.5;B.vz-=nz*v*.5}for(const f of G.F){f.x=cl(f.x,-HALF,HALF);f.z=cl(f.z,-HALF,HALF)}}
 if(G.phase==='fight'&&G.clock<=0&&!G.net?.guest)endRound(G)}
export function endRound(G,cards){if(cards)G.cards=cards;else score(G);G.ev.push(['end',G.rn]);if(G.rn>=G.rounds)decide(G);else{G.rn++;G.phase='rest';G.wait=REST;corner(G)}}

// ---------------------------------------------------------------- the other man is a person on another device. Each device moves and hurts only its own man; the
// ring is turned half round between them, so everybody sees himself on the left. The host keeps the clock and the cards
const r3=x=>Math.round(x*1000)/1000;
export const tell=f=>[f.x,f.z,f.vx,f.vz,f.blk,f.sta,f.max,f.head,f.body,f.dz,f.stun].map(r3);
export function hear(G,m,lag=.04){const f=G.F[1],me=G.F[0],num=(x,a,b)=>Number.isFinite(x)?cl(x,a,b):0;if(!m||typeof m!=='object')return;
 if(Array.isArray(m)){if(G.phase!=='fight'&&G.phase!=='count'&&G.phase!=='ready')return;const vx=-num(m[2],-3,3),vz=-num(m[3],-3,3);if(!(f.down>0)){f.tx=-num(m[0],-HALF,HALF)+vx*lag;f.tz=-num(m[1],-HALF,HALF)+vz*lag;f.vx=vx;f.vz=vz}f.blk=num(m[4],0,1);f.sta=num(m[5],0,1);f.max=num(m[6],.5,1);f.head=num(m[7],0,1);f.body=num(m[8],0,1);f.dz=num(m[9],0,9);f.stun=num(m[10],0,.6);if(Number.isFinite(m[11])&&G.net.guest&&G.phase==='fight')G.clock=num(m[11],0,G.len);return}
 if(m.e==='throw'&&PUNCH[m.k]&&G.phase==='fight'&&!(f.down>0)){const p=PUNCH[m.k],at=num(m.at,p.at*.85,p.at*1.6);f.act={k:m.k,p,t:Math.min(lag,at*.45),at,rec:num(m.rec,.1,1),id:num(m.id,0,1e6),slip:SLIP[m.s]?m.s:null,aim:null,hit:0};f.slip=null;f.st.t++;f.now.t++;G.ev.push(['throw',1,m.k])}
 else if(m.e==='slip'&&SLIP[m.k]&&G.phase==='fight'){f.slip={k:m.k,t:lag};f.act=null;G.ev.push(['slip',1,m.k])}
 else if(m.e==='hit'&&PUNCH[m.k]){const R={k:['miss','block','part','glance','hit'].includes(m.r)?m.r:'miss',why:m.w==='slip'?'slip':'air',p:PUNCH[m.k],E:num(m.E,0,2.2),T:num(m.T,0,2.2),ctr:!!m.c,q:1,bl:num(m.b,0,1),mph:Math.round(num(m.v,0,45))};if(me.lastTold===m.id)return;me.lastTold=m.id;hurt(G,me,f,R);G.ev.push(['hit',0,m.k,R])}
 else if(m.e==='down'&&PUNCH[m.k]&&G.phase==='fight'){drop(G,f,me,{k:'hit',p:PUNCH[m.k],E:1,T:1,mph:Math.round(num(m.v,0,45))})}
 else if(m.e==='rise'&&f.down>0)stand(G,f)
 else if(m.e==='out'&&f.down>0)stop(G,0,'KO',`Counted out in round ${G.rn}`)
 else if(m.e==='end'&&G.net.guest&&(G.phase==='fight'||G.phase==='ready')&&m.n===G.rn&&Array.isArray(m.c))endRound(G,m.c.slice(0,3).map(c=>c.slice(0,9).map(x=>[num(x[1],6,10),num(x[0],6,10)])))}
