// One on one: the rules and both brains, with no graphics (tests/street_sim.mjs plays thousands of games on it).
// The rim is at 0,0 and z runs away from it, in metres. No dice: a shot goes in or not by the release, the distance and the hand in
// your face; a defender is beaten because he really is late or leaning the wrong way.
export const ARC=7.24,CORNER=6.7,CLOCK=12;
const hyp=Math.hypot,cl=(x,a,b)=>Math.max(a,Math.min(b,x)),lp=(a,b,t)=>a+(b-a)*t;
export const far=(x,z)=>hyp(x,z)>ARC||Math.abs(x)>CORNER&&z<2.75;
// five opponents, each better than the last: feet, reaction, jump shot, handle
export const OPP=[
 {n:'Ty',d:'Slow feet. Take him to the rim.',num:7,sk:.05,top:4.15,rt:.34,shot:.15},
 {n:'Dez',d:'Shoots it if you sag off him.',num:12,sk:.25,top:4.45,rt:.30,shot:.6},
 {n:'Marlo',d:'Quick hands and a quick first step.',num:3,sk:.5,top:4.8,rt:.255,shot:.58},
 {n:'Juno',d:'Reads the first move. Give a second one.',num:21,sk:.7,top:4.95,rt:.215,shot:.7},
 {n:'The Champ',d:'No weakness. Make him lean.',num:1,sk:.95,top:5.15,rt:.18,shot:.9}];
// a club's man in the season: r is how good the club is (0 to 1); q leans him to defence (below 0) or to scoring
export const clubMan=(r,q=0)=>({sk:cl(.08+.84*r,0,1),top:4.2+.92*r,rt:cl(.335-.15*r+q*.02,.17,.36),shot:cl(.2+.66*r+q*.12,.1,.95)});
export const body=(x,z)=>({x,z,vx:0,vz:0,stun:0,air:-1,jx:0,jz:0,busy:0,kind:'',dir:0});
export function match(o={}){const G={opp:o.opp||OPP[0],up:o.up||(()=>0),rnd:o.rnd||Math.random,to:o.to||7,by:o.by||1,cap:o.cap||99,s:[0,0],turn:0,over:false,ev:[]};G.lv=o.D||0;G.sk=cl(G.opp.sk+G.lv*.22,0,1.1);check(G);return G}
// a new possession: checked at the top, defender in front
export function check(G){G.A=body(0,8.6);G.B=body(0,7.1);G.clock=CLOCK;G.t=0;G.shot=null;G.hist=[];G.hand=1;G.cd=0;G.rc=0;G.live=false;G.res=null;G.ai={t:.5+G.rnd()*.3,load:0,side:G.rnd()<.5?-1:1,n:0,mode:'probe',seen:0};G.fakes=G.fakes||0;G.sp=0}
export const go=(p,ax,az,top,acc,dt)=>{const l=hyp(ax,az),k=l>1?1/l:1,wx=ax*k*top,wz=az*k*top,dx=wx-p.vx,dz=wz-p.vz,d=hyp(dx,dz),m=acc*dt;if(d<=m){p.vx=wx;p.vz=wz}else{p.vx+=dx/d*m;p.vz+=dz/d*m}};
export const put=(p,dt)=>{p.x=cl(p.x+p.vx*dt,-7.7,7.7);p.z=cl(p.z+p.vz*dt,-.9,11.4)};
// how well the shooter A is covered by B right now: 0 all alone .. 1 smothered
export function cover(A,B,up){const dd=hyp(B.x-A.x,B.z-A.z),r=hyp(A.x,A.z)||1,f=dd<.01?1:((B.x-A.x)*-A.x+(B.z-A.z)*-A.z)/(dd*r);return cl((1.95-dd)/1.1,0,1)*cl((f+.35)/.8,0,1)*(up===true?1:up||.62)}      // (up: a hand in the air, a jump, or a number between)
export const handUp=p=>p.air>.05&&p.air<.62;
// in a team game (trio.js) every defender's hands count, not only the man in front
const cv=(G,p,q,u)=>G.cov?G.cov(p,u):cover(p,q,u);
// half the width of the green for a shot from here with this much cover
export const green=(G,d,c,kind)=>(G.A.en==null?1:.84+.16*cl(G.A.en*3,0,1))*(kind==='layup'?.125*(G.cov?.8+.5*G.A.k.fin:1)*(1-.72*c)*(1+G.up('rel')*.05):cl(.088-d*.0044,.03,.08)*(1-.78*c)*(1+G.up('rel')*.055)*(1-G.lv*.25));
export function crossOver(G,p,q,dir,who){if(p.busy>0||p.stun>0||G.cd>0&&who===0||G.shot)return false;p.kind='cross';p.dir=dir;p.busy=.26;p.vx=dir*(who?5.2+G.sk*1.5:6.1);p.vz=Math.min(p.vz,-.8);{const near=hyp(p.x-q.x,p.z-q.z)<1.5,run=p.vz<-2.4;p.st=run?'back':near&&(G.xn=(G.xn||0)+1)%2?'tween':'cross'}G.hand=dir;G.cd=.8;G.ev.push('cross');if(!who){G.xs=(G.xs||0)+1;if(G.xs===3)G.ev.push('sitting');if(G.xs>=5&&hyp(p.x-q.x,p.z-q.z)<1.7&&q.stun<=0&&q.air<0){G.xs=2;end(G,'strip');return true}}
 // he was leaning the other way: his feet go
 if((who||G.xs<3)&&q.vx*dir<-1.7&&hyp(p.x-q.x,p.z-q.z)<2.1&&q.stun<=0){q.stun=who?.32:.55;q.vx*=.4;G.ev.push('ankles')}return true}
// a spin: he turns his back to the defender and rolls off him to the other side. It works on a man who is up on him and square; one who
// has given ground just waits for it
export function spin(G,p,q,dir,who){if(p.busy>0||p.stun>0||G.cd>0&&who===0||G.shot)return false;const r=hyp(p.x,p.z)||1,ux=-p.x/r,uz=-p.z/r,dd=hyp(p.x-q.x,p.z-q.z);p.kind='spin';p.dir=dir;p.busy=.44;p.vx=ux*3.4+(-uz)*-dir*3.5;p.vz=uz*3.4+ux*-dir*3.5;G.hand=dir;G.cd=1.15;G.ev.push('spin');
 const sq=dd<1.35&&q.stun<=0&&q.air<0;if(sq&&(G.sp=(G.sp||0)+1)<3){q.stun=who?.26:.40;q.vx*=.3;q.vz*=.3;G.ev.push('spun')}else if(!who&&sq&&G.sp>=3){G.sp=1;end(G,'strip');return true}if(!who)G.xs=Math.max(0,(G.xs||0)-1);return true}
// a hesitation: the shoulders and the ball sell the crossover, then he goes the same way he was going
export function hesi(G,p,q,who){if(p.busy>0||p.stun>0||G.cd>0&&who===0||G.shot)return false;const d=G.hand,near=hyp(p.x-q.x,p.z-q.z)<2.1;p.kind='hesi';p.dir=d;p.busy=.30;p.vx=d*2.2;p.vz=Math.min(p.vz,-1.2);G.cd=.8;G.ev.push('hesi');
 // he only bites if he has seen the real thing lately
 if(near&&(G.xs||0)>=1&&q.stun<=0&&q.air<0){q.stun=who?.18:.30;q.vx=-d*2.4;G.ev.push('ankles')}if(!who)G.xs=Math.max(0,(G.xs||0)-1);return true}
export function stepBack(G,p){if(p.busy>0||p.stun>0||G.cd>0||G.shot)return false;const r=hyp(p.x,p.z)||1;p.kind='back';p.busy=.3;p.vx=p.x/r*4.9;p.vz=p.z/r*4.9;G.cd=1;G.sb=G.t;G.ev.push('back');if(G.turn===0)G.xs=Math.max(0,(G.xs||0)-2);return true}
export function fake(G,p,q){if(p.busy>0||p.stun>0||G.cd>0||G.shot)return false;p.kind='fake';p.busy=.36;p.vx*=.1;p.vz*=.1;G.cd=.9;G.ev.push('fake');const near=hyp(p.x-q.x,p.z-q.z)<2.3;if(near)q.fk=G.fakes>0?0:G.opp.rt*.7;G.fakes=2;G.xs=Math.max(0,(G.xs||0)-2);return true}
export function shoot(G,p,q){if(p.busy>.12||p.stun>0||G.shot)return false;const d=hyp(p.x,p.z),sp=-(p.vx*p.x+p.vz*p.z)/(d||1),c=cv(G,p,q,false);
 const kind=d<2.7?(sp>(G.cov?1.5-.9*p.k.fin:2.6)&&(G.front?G.front(p)-.62*p.k.fin:c)<.44&&!p.nd?'dunk':'layup'):'jumper';const sd=p.x,lat=Math.abs(sd)/(d||1),wide=c<.12;const st=kind==='dunk'?(p.z<.9?'reverse':sp>4.3&&wide?((G.dk=(G.dk||0)+1)%3===0?'windmill':G.dk%3===1?'tomahawk':'two'):lat>.75?'one':'two'):kind==='layup'?(p.z<.8?'reverse':c>.45&&d>1.7?'floater':'roll'):p.kind==='back'||G.sb>G.t-.45?'fade':hyp(p.vx,p.vz)>1.6?'pull':'set';
 G.shot={kind,st,t:0,d,two:far(p.x,p.z),c0:c,x:p.x,z:p.z,need:kind==='jumper'?.62:.52,by:G.turn};if(G.turn===1)G.shot.need*=lp(1.02,.70,cl(G.sk,0,1));G.ev.push('up');return true}
// let go: v is the meter (the green sits at .9). Returns the grade.
export function release(G,v){const s=G.shot;if(!s||s.done)return null;const p=G.A,q=G.near?G.near(p):G.B,c=cv(G,p,q,G.cov?null:handUp(q)),w=green(G,s.kind==='jumper'?s.d:1,c,s.kind),e=v-.9,dd=hyp(q.x-p.x,q.z-p.z);s.done=true;s.c=c;s.e=e;s.w=w;
 const blk=G.cov?G.gets(p,q,s,dd):c>.7&&dd<.95&&handUp(q)&&q.air<.45;s.block=blk;if(blk)s.bk=q;s.made=!blk&&(s.kind==='dunk'||Math.abs(e)<=w);G.ev.push('let');
 return {tier:blk?'bad':s.kind==='dunk'?'perfect':Math.abs(e)<=w*.4?'perfect':Math.abs(e)<=w?'good':Math.abs(e)<=w+.06?'ok':'bad',e,c,w}}
export function settle(G){const s=G.shot;if(!s)return;if(s.made)G.s[G.turn]+=s.two?2:1;end(G,s.made?'made':s.block?'block':'miss')}
const end=(G,why)=>{if(G.on){G.on(why);return}G.res=why;G.ev.push(why);{const m=Math.max(...G.s);if(m>=G.to&&(m-Math.min(...G.s)>=G.by||m>=G.cap))G.over=true}G.fakes=Math.max(0,(G.fakes||0)-1)};
export function next(G){G.turn^=1;check(G)}
export function jump(p){if(p.air>=0||p.stun>0)return false;p.air=0;return true}
export function reach(G){const p=G.B,q=G.A;if(p.stun>0||p.air>=0||G.rc>0||G.shot||G.turn!==1)return false;G.rc=.5;const near=hyp(p.x-q.x,p.z-q.z)<1.45,open=G.ai.load>0&&!G.ai.feint||q.kind==='cross'&&q.busy>.12;if(near&&open){G.stolen=(G.stolen||0)+1;end(G,'steal');return true}p.stun=.5;G.ev.push('reach');return false}
// one step. inp: {x,y} the stick (y up is toward the rim); offence and defence get the same stick
export function step(G,dt,inp){if(G.res)return;G.t+=dt;const A=G.A,B=G.B,me=G.turn===0?A:B,cpu=G.turn===0?B:A;
 for(const p of [A,B]){p.stun=Math.max(0,p.stun-dt);p.busy=Math.max(0,p.busy-dt);if(!p.busy)p.kind='';if(p.air>=0){p.air+=dt;if(p.air>.78)p.air=-1}}G.cd=Math.max(0,G.cd-dt);G.rc=Math.max(0,G.rc-dt);
 if(!G.live&&(hyp(inp.x,inp.y)>.2||G.turn===1&&G.t>.7||G.shot))G.live=true;
 if(G.live&&!G.shot){G.clock-=dt;if(G.clock<=0){end(G,'clock');return}}
 G.hist.push({t:G.t,x:A.x,z:A.z,vx:A.vx,vz:A.vz,shot:!!G.shot});while(G.hist.length>60)G.hist.shift();
 // the shooter gathers, then hangs; a layup carries him to the rim
 for(const p of [A,B])if(p.busy>0&&p.kind==='hesi'&&p.busy<.13&&p===A){p.vx=p.dir*4.9;p.vz=-3.2}
 if(G.shot){const s=G.shot;s.t+=dt;if(s.kind==='jumper'){A.vx*=1-Math.min(1,dt*9);A.vz*=1-Math.min(1,dt*9)}else{const d=hyp(A.x,A.z)||1,sp=d>.75?Math.max(2.4,hyp(A.vx,A.vz)):0;A.vx=lp(A.vx,-A.x/d*sp,Math.min(1,dt*8));A.vz=lp(A.vz,-A.z/d*sp,Math.min(1,dt*8))}}
 // you
 const mt=me===A?5.0:4.95+G.up('range')*.05,ax=inp.x,az=-inp.y;
 if(me.stun>0){me.vx*=1-dt*7;me.vz*=1-dt*7}else if(me===A){if(!G.shot&&!A.busy)go(A,ax,az,mt,16,dt)}else if(me.air<0)go(B,ax,az,mt,19,dt);
 // him
 if(cpu===B)guard(G,B,A,dt);else attack(G,A,B,dt);
 put(A,dt);put(B,dt);
 // bodies: the ball handler cannot run through a set defender
 const dx=A.x-B.x,dz=A.z-B.z,dd=hyp(dx,dz)||.01,R=.62;if(dd<R){const k=(R-dd)/dd;A.x+=dx*k*.75;A.z+=dz*k*.75;B.x-=dx*k*.25;B.z-=dz*k*.25;const vn=(A.vx*dx+A.vz*dz)/dd;if(vn<0){A.vx-=vn*dx/dd*.9;A.vz-=vn*dz/dd*.9}}}
// the computer's defence: it plays what it saw a moment ago, stays between you and the rim, and gets a hand up
export function guard(G,p,q,dt){
 // the same crossover over and over: he starts sitting on it (a step back or a fake makes him honest again)
 const sit=cl(((G.xs||0)-2)*.25,0,1),rt=cl(G.opp.rt-G.lv*.055,.125,.5)*(q.kind==='cross'?1-.75*sit:1);
 // stand still with the ball in front of him and he picks your pocket
 const nr=hyp(p.x-q.x,p.z-q.z)<1.35&&hyp(q.vx,q.vz)<1.1&&!G.shot&&q.kind!=='fake'&&!q.post&&p.stun<=0;G.idle=nr?(G.idle||0)+dt:0;if(G.idle>lp(2.6,1.15,cl(G.sk,0,1))){G.idle=0;end(G,'poke');return}
 let h=G.hist[0];for(const k of G.hist)if(k.t<=G.t-rt)h=k;const r=hyp(h.x,h.z)||1,top=G.opp.top+G.lv*.25;
 if(p.fk!=null&&p.fk>0){p.fk-=dt;if(p.fk<=0)jump(p)}
 if(h.shot&&G.shot&&p.air<0&&p.stun<=0){const s=G.shot;if(hyp(p.x-q.x,p.z-q.z)<2.5&&s.t>rt*.8+(s.jt||0)&&!s.cj){s.cj=1;jump(p)}}
 if(p.stun>0){p.vx*=1-dt*6;p.vz*=1-dt*6;return}if(p.air>=0){p.vx*=1-dt*2.5;p.vz*=1-dt*2.5;return}
 const gap=q.post?.58:r>9?2.4:r>7.6?1.25:lp(1.2,.95,G.sk),px=h.x+h.vx*(.10+G.sk*.10),pz=h.z+h.vz*(.10+G.sk*.06),pr=hyp(px,pz)||1,g=Math.min(gap,pr*.6);const tx=px-px/pr*g,tz=pz-pz/pr*g,ex=tx-p.x,ez=tz-p.z,l=hyp(ex,ez);
 go(p,ex/(l||1)*Math.min(1,l*3),ez/(l||1)*Math.min(1,l*3),G.shot?top*.9:top,lp(11,18,G.sk)*(1+sit*.6),dt)}
// he shoots by your rules: a release, a green that a hand in his face shrinks, and his own steadiness (better shooters miss it by less)
export const wob=G=>G.opp.err||lp(.085,.034,cl(G.opp.shot+G.lv*.1,0,1)),gauss=G=>Math.sqrt(-2*Math.log(G.rnd()+1e-9))*Math.cos(6.283*G.rnd());
export const odds=(G,kind,d,c)=>{const x=(kind==='layup'?.125*(1-.72*c):cl(.088-d*.0044,.03,.08)*(1-.78*c))/wob(G);return 1-Math.exp(-.8*x-.35*x*x)};   // about how often that goes in
// the computer's offence: probe, dip and cross, take the open side, pull up when you sag; it hits what you do not contest
export function attack(G,p,q,dt){const a=G.ai,r=hyp(p.x,p.z)||1,dd=hyp(p.x-q.x,p.z-q.z),top=G.opp.top+.35+G.lv*.2;
 if(G.shot){const s=G.shot;if(!s.done&&s.t>=s.need-.04){release(G,.9+gauss(G)*wob(G));const w=s.kind==='layup'?.125*(G.cov?.8+.5*p.k.fin:1)*(1-.72*s.c):cl(.088-s.d*.0044,.03,.08)*(1-.78*s.c);s.made=!s.block&&(s.kind==='dunk'&&s.c<.75||Math.abs(s.e)<=w)}return}
 if(!G.live)return;if(p.stun>0||p.busy>0){if(a.load>0)a.load=0;return}
 if(a.load>0){a.load-=dt;p.vx*=1-dt*6;p.vz*=1-dt*6;if(a.load<=0&&a.feint){a.feint=false;a.t=.25;a.n--;a.fn=(a.fn||0)+1;return}if(a.load<=0){if(G.sk>.45&&dd<1.35&&r<6.2&&G.rnd()<.35)spin(G,p,q,a.side,1);else crossOver(G,p,q,a.side,1);a.t=.42;a.mode='drive'}return}
 a.t-=dt;const off=(p.x*q.z-p.z*q.x)/r;   // which side of the lane you have left open (positive: his right)
 const want=lp(.40,.56,cl(G.sk,0,1))-(1-G.clock/CLOCK)*.28;   // how good a look he holds out for, less as the clock runs
 // what the cover will be once your hand is up is what counts; better players see it sooner
 const cu=cv(G,p,q,true);
 if(G.clock<.9||r<2.6&&odds(G,'layup',r,cu)>want*.8){shoot(G,p,q);return}
 if(r<8.3&&r>3&&odds(G,'jumper',r,cu)>want-(far(p.x,p.z)?G.cov?.03:.1:0)){a.seen+=dt;if(a.seen>lp(.42,.06,G.sk)){shoot(G,p,q);return}}else a.seen=0;
 if(r<2.7){stepBack(G,p);G.cd=0;a.t=.05;a.mode='drive';return}
 // you are backing up with him: he stops dead and steps back
 if(a.mode==='drive'&&r<6.6&&G.sk>.3&&(q.vx*p.x+q.vz*p.z)/r<-2.2&&dd<1.7&&a.n!==a.sb&&G.rnd()<dt*lp(.6,3.2,G.sk)){a.sb=a.n;G.cd=0;stepBack(G,p);a.t=.35;return}
 const ux=-p.x/r,uz=-p.z/r,past=((q.x-p.x)*ux+(q.z-p.z)*uz)<.15&&dd<2.5;   // you are beaten: go
 if(past){go(p,ux,uz,top*1.03,15,dt);return}
 if(a.t<=0){if(a.mode==='drive'&&a.n<3||a.mode==='probe'){a.n++;a.load=lp(.36,.22,G.sk)*(1-G.lv*.22);a.feint=(a.fn||0)<2&&G.rnd()<lp(.1,.4,cl(G.sk,0,1))+G.lv*.14+(.15+G.lv*.1)*(G.stolen||0);if(a.feint)a.load*=.8;const lean=Math.abs(q.vx)>1?-Math.sign(q.vx):off>0?1:-1;a.side=G.rnd()<.18?-lean:lean;return}a.mode='probe';a.n=0;a.t=.5}
 if(a.mode==='probe'){const w=a.side*.55;go(p,w,-.18,top*.62,12,dt)}else{const s=Math.abs(off)>.22?Math.sign(off):a.side,tx=ux+(-uz)*-s*.75,tz=uz+ux*-s*.75;go(p,tx,tz,top,14,dt)}}
