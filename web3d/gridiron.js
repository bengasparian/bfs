// The rules and physics of BFS Football (no graphics here, so thousands of drives can be played out in a test: tests/drive_sim.mjs).
// Eleven against eleven on a full field, in yards: x across (0 the middle, + to the offence's right), y up the field (0 your own goal line,
// 100 theirs). Receivers run real routes and lose speed when they cut; defenders play man or zone, trail the man they cover by their
// reaction time, and break on the ball when it is thrown. Whether a pass is caught depends only on where the ball, the receiver
// and the nearest defender are when it comes down. What the defence calls is a surprise; what happens after the snap is not a dice roll.
import {plan,engage,contest} from './trenches.js';
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t;
export const SIDE=26.65,HASH=3.08,GYD=10.7,EZ=10;
const hyp=Math.hypot;
// routes: points from where he lines up, [toward his own sideline (+) or the middle (-), up the field]; stop: he settles at the last one
const R={go:{p:[[0,14],[0,60]]},fade:{p:[[2,10],[3,60]]},seam:{p:[[0,60]]},slant:{p:[[0,3],[-24,18]]},hitch:{p:[[0,6.5],[-.6,5.3]],stop:1},out:{p:[[0,5.5],[14,6.5]]},deepout:{p:[[0,12.5],[14,13.5]]},
 curl:{p:[[0,12.5],[-1.6,10.4]],stop:1},comeback:{p:[[0,15.5],[3,13]],stop:1},post:{p:[[0,12],[-12,36],[-14,60]]},corner:{p:[[0,11.5],[12,25],[14,30]]},dig:{p:[[0,12.5],[-40,13.5]]},cross:{p:[[-3,4],[-36,10]]},drag:{p:[[-2,2.4],[-40,3.8]]},
 stick:{p:[[0,6.2],[2,6.2]],stop:1},flat:{p:[[5,1.5],[16,3.4]]},swing:{p:[[7,-1],[13,1.5]]},wheel:{p:[[7,.5],[10,7],[10.5,60]]},check:{p:[[1.5,4.2]],stop:1,wait:.9},block:{p:[]},screen:{p:[[5.5,.4]],stop:1,wait:.5},stalk:{p:[]}};
// the playbook. X is the split end (left), Z the flanker (right), H the slot (right), Y the tight end (left), B the back
export const PLAYS=[
 {k:'slants',n:'Double slants',t:'quick',X:'slant',Z:'slant',H:'flat',Y:'stick',B:'swing',tip:'Three steps and throw. Beats man and soft corners.'},
 {k:'stick',n:'Stick',t:'quick',X:'hitch',Z:'fade',H:'out',Y:'stick',B:'swing',tip:'Read the linebacker: throw where he is not.'},
 {k:'hitches',n:'Hitches',t:'quick',X:'hitch',Z:'hitch',H:'seam',Y:'hitch',B:'check',tip:'Easy yards when the corners play off.'},
 {k:'screen',n:'Back screen',t:'quick',X:'go',Z:'go',H:'dig',Y:'stalk',B:'screen',scr:1,tip:'Let the rush come, then flip it over their heads. Beats a blitz.'},
 {k:'mesh',n:'Mesh',t:'mid',X:'dig',Z:'post',H:'drag',Y:'drag',B:'wheel',tip:'Two crossers rub off their men. Beats man coverage.'},
 {k:'smash',n:'Smash',t:'mid',X:'hitch',Z:'hitch',H:'corner',Y:'corner',B:'check',tip:'Short and high on the same corner. Beats two deep safeties.'},
 {k:'curls',n:'Curl and flat',t:'mid',X:'curl',Z:'curl',H:'flat',Y:'curl',B:'flat',tip:'They settle between the zones. Beats three deep.'},
 {k:'dagger',n:'Dagger',t:'mid',X:'comeback',Z:'dig',H:'seam',Y:'drag',B:'check',tip:'The seam clears the safety out, the dig comes in behind him.'},
 {k:'verts',n:'Four verticals',t:'deep',X:'go',Z:'go',H:'seam',Y:'seam',B:'check',tip:'Four runners, at most three deep. Find the seam.'},
 {k:'post',n:'Post and cross',t:'deep',X:'post',Z:'deepout',H:'cross',Y:'block',B:'check',tip:'If the deep safety takes the cross, throw the post.'},
 {k:'sail',n:'Sail',t:'deep',X:'post',Z:'go',H:'corner',Y:'cross',B:'flat',tip:'Three levels on the right side. Someone is open.'},
 {k:'pa',n:'Play action deep',t:'deep',X:'post',Z:'corner',H:'cross',Y:'block',B:'block',pa:1,tip:'A fake handoff pulls the linebackers up. Best when they expect a run.'},
 {k:'iz',n:'Inside zone',t:'run',run:.4,hole:1.2,tip:'Up the middle. Best against two deep safeties.'},
 {k:'power',n:'Power',t:'run',run:.5,hole:3.4,tip:'Pulls a guard to the right tackle. Follow him.'},
 {k:'oz',n:'Outside zone',t:'run',run:.55,hole:7.5,tip:'Stretch it, find a lane, cut up.'},
 {k:'draw',n:'Draw',t:'run',run:.95,hole:0,tip:'Looks like a pass. Punishes a hard rush.'}];
export const play=k=>PLAYS.find(p=>p.k===k);
// what the defence can call. deep: how many safeties show before the snap
export const DEF={c1:{n:'Man, one safety deep',deep:1,man:1},c2:{n:'Two deep zone',deep:2},c3:{n:'Three deep zone',deep:1},c4:{n:'Four deep zone',deep:2},c0:{n:'All-out blitz',deep:0,man:1,bl:2},zb:{n:'Zone blitz',deep:1,bl:1}};
export function callDefence(rnd,{D=0,down=1,dist=10,yl=50}={}){const long=dist>=8&&down>=3,short=dist<=2;const w={c1:3,c2:3,c3:3.5,c4:long?3:1.5,c0:(.4+D*1.2)*(short?1.8:1)*(yl>85?1.5:1),zb:.6+D*1.6};let t=0;for(const k in w)t+=w[k];let u=rnd()*t;for(const k in w){u-=w[k];if(u<=0)return k}return 'c3'}
// what they weigh, in kilos
const KG={OL:141,DL:138,LB:108,TE:113,QB:100,RB:97,WR:91,CB:89,S:92};export const kg=p=>KG[p.pos];
const SPD={WR:8.9,TE:7.9,RB:8.5,QB:7,OL:5,DL:6.1,LB:7.5,CB:8.75,S:8.6};
// and nobody in a position group is the same: how fast each man runs against his group's average, and how quickly he gets there. The
// split end is the burner, the left guard is the slow one, one corner can be beaten deep
export const MEN={X:[1.035,.96],Z:[1,1],H:[1,1],Y:[1,1.04],B:[1,1.08],QB:[1,1],LT:[1.02,1],LG:[.97,.95],C:[1,1],RG:[1.05,1.05],RT:[.96,.95],CX:[1.01,1],CZ:[.985,1.02],N:[.98,1.02],FS:[1.02,1],SS:[.98,1],M:[.975,.95],W:[1.01,1],D1:[1.05,1.1],D2:[.95,.9],D3:[.95,.9],D4:[1.05,1.1]};
/* o: {yl: the line of scrimmage, bx: the ball's x, play, flip, def, D: difficulty 0..1.15, up:{arm,line,hands,legs} 0..5, rnd} */
export function newPlay(o){const {yl,bx=0,D=0,up={}}=o,rnd=o.rnd||Math.random,pl=play(o.play),f=o.flip?-1:1,def=DEF[o.def],P={o,play:pl,def,D,yl,bx,t:0,phase:'pre',P:[],ball:{x:bx,y:yl,h:.15},carrier:null,res:null,ev:[],up:{arm:0,line:0,hands:0,legs:0,...up}};
 const A=(s,k,pos,x,y,m={})=>{const p={s,k,pos,x:clamp(x,-SIDE+1.4,SIDE-1.4),y,vx:0,vy:0,fx:0,fy:s==='O'?1:-1,spd:SPD[pos]*MEN[k][0]*(o.tm?o.tm[s]:1),acc:MEN[k][1],st:'set',en:1,...m};P.P.push(p);P[k]=p;return p};
 // the offence
 ['LT','LG','C','RG','RT'].forEach((k,i)=>A('O',k,'OL',bx+(i-2)*1.65,yl-.9-(i===2?-.25:Math.abs(i-2)*.12)));
 A('O','QB','QB',bx,yl-(pl.pa||0?4.6:5));A('O','B','RB',bx-1.7*f*(pl.run?1:-1)*(pl.hole===0?0.9:1),yl-5.1);
 A('O','X','WR',bx-16.5*f,yl-.6);A('O','Z','WR',bx+17*f,yl-1.3);A('O','H','WR',bx+9*f,yl-1.4);A('O','Y','TE',bx-4.9*f,yl-1);
 for(const k of ['X','Z','H','Y','B']){const p=P[k];p.route=pl.run?(k==='B'?R.block:R.stalk):R[pl[k]];p.rn=pl.run?'':pl[k];if(!pl.run&&!p.route.p.length)p.stay=1;p.leg=0;p.x0=p.x;p.y0=p.y;p.out=Math.sign(p.x-bx)||1}
 // the defence: four linemen, two linebackers, five backs
 const X=P.X,Z=P.Z,H=P.H,Y=P.Y,c=o.def,press=def.man?1:0,off=c==='c2'?5:press?lerp(4.6,3.6,Math.min(1,D)):7;
 [-4.6,-1.3,1.3,4.6].forEach((x,i)=>A('D','D'+(i+1),'DL',bx+x,yl+.9));
 const wl=def.bl&&D<.75?1.9:4.4;                      // blitzers creep up; the best defences hide it
 A('D','M','LB',bx-1.9*f,yl+(def.bl===2?wl:4.5),{});A('D','W','LB',bx+3*f,yl+(def.bl?wl:4.4));
 A('D','CX','CB',X.x+.6*f,yl+off);A('D','CZ','CB',Z.x-.6*f,yl+off);A('D','N','CB',H.x-.5*f,yl+(press?4:5.2));
 // the safeties: a disguised look at the higher levels shows two deep and rotates at the snap
 const dis=D>.55&&rnd()<(D-.45),deep=dis?(def.deep===1?2:1):def.deep;P.show=deep;
 A('D','FS','S',bx+(deep===2?8.5*f:0),yl+(def.deep===0&&!dis?7:13));A('D','SS','S',deep===2?bx-8.5*f:Y.x-1*f,yl+(deep===2?13:7));
 const top=P.top=Math.max(0,Math.min(1.4,(D-.75)*4));   // the last level is a real step up: closer, quicker, and the rush gets home
 P.lag=lerp(.27,.1,Math.min(1,D))-Math.max(0,D-1)*.1-top*.03;const V=1+Math.min(1.15,D)*.07+top*.02;for(const p of P.P)if(p.s==='D')p.spd*=V;
 const man=(k,t,q={})=>Object.assign(P[k],{job:'man',who:t,...q}),zone=(k,x,y,r,dp)=>Object.assign(P[k],{job:'zone',zx:clamp(x,-24,24),zy:yl+y,zr:r,deep:dp}),blitz=k=>P[k].job='rush';
 for(const k of ['D1','D2','D3','D4'])P[k].job='rush';
 const L=-1*f,Q=1*f;                                    // toward X's side, toward Z's side
 if(c==='c1'){man('CX','X');man('CZ','Z');man('N','H');man('SS','Y');man('W','B');zone('M',bx,9,8);zone('FS',bx,18,30,1)}
 else if(c==='c0'){man('CX','X');man('CZ','Z');man('N','H');man('SS','Y');man('FS','B');blitz('M');blitz('W')}
 else if(c==='c2'){zone('CX',bx+L*18,6,8);zone('CZ',bx+Q*18,6,8);zone('N',bx+Q*9,9,7.5);zone('M',bx+L*8,9.5,7.5);zone('W',bx,10,7);zone('FS',bx+Q*12,18,18,1);zone('SS',bx+L*12,18,18,1)}
 else if(c==='c4'){zone('CX',bx+L*18,16,9,1);zone('CZ',bx+Q*18,16,9,1);zone('FS',bx+Q*7,16,9,1);zone('SS',bx+L*7,16,9,1);zone('N',bx+Q*12,6,8);zone('M',bx+L*11,6,8);zone('W',bx,7,8)}
 else{zone('CX',bx+L*17,17,11,1);zone('CZ',bx+Q*17,17,11,1);zone('FS',bx,18,14,1);zone('N',bx+Q*13,7,8);zone('SS',bx+L*12,7,8);if(c==='zb'){blitz('W');zone('M',bx,8.5,9)}else{zone('M',bx+L*4,9,7);zone('W',bx+Q*5,9,7)}}
 // who blocks whom. Nothing here says how long it lasts: that is between the two of them (trenches.js)
 const rush=P.P.filter(p=>p.job==='rush'),hold=(a,b)=>{if(a.blk&&a.blk.by===a)a.blk.by=null;/* the man he had is free now */if(b.by&&b.by.blk===b)b.by.blk=null;a.blk=b;b.by=a;b.free=99;b.e=null};for(const d of P.P)if(d.s==='D'&&(d.pos==='DL'||d.job==='rush'))d.plan=plan(d,P,rnd);
 if(!pl.run){const dl=['D1','D2','D3','D4'].map(k=>P[k]);[['LT',0],['LG',1],['RG',2],['RT',3]].forEach(([k,i])=>hold(P[k],dl[i]));const bz=rush.filter(p=>p.pos!=='DL');
  if(bz.length){hold(P.C,bz[0]);if(bz[1]&&(pl.B==='block'||pl.B==='check')){hold(P.B,bz[1]);P.B.stay=1}}else P.C.help=dl[rnd()<.5?1:2];      // nobody for the centre: he helps on a tackle
  if(pl.Y==='block'){P.Y.stay=1;P.Y.help=dl[f>0?0:3]}if(pl.scr)rush.forEach(p=>{p.let=.95+(p.pos==='DL'?.2:0)})}
 else{const s=pl.hole>=0?f:-f;P.dir=s;[['LT',0],['LG',1],['RG',2],['RT',3]].forEach(([k,i])=>hold(P[k],P['D'+(i+1)]));
  const near=P.M.x*s>P.W.x*s?P.M:P.W,far=near===P.M?P.W:P.M;hold(P.C,far);if(pl.k==='power'){const g=s>0?P.LG:P.RG,old=g.blk;hold(g,near);hold(P.C,old);g.pull=1}
  hold(P.X,P.CX);hold(P.Z,P.CZ);hold(P.H,P.N);hold(P.Y,P.SS)}
 P.react=lerp(.3,.14,Math.min(1,D))-P.top*.02;P.brk=lerp(.55,.22,Math.min(1,D));P.leg_=lerp(.75,.32,Math.min(1,D))+P.up.legs*.03;return P}
const held=(d,t)=>d.by&&t<d.free&&hyp(d.x-d.by.x,d.y-d.by.y)<1.65;
export const snap=P=>{if(P.phase!=='pre')return;P.phase='live';P.t=0;P.ball.by='QB';P.carrier=P.QB;P.C.sn=1;P.ev.push('snap')};
// steering: speed changes at a limited rate, so a sharp cut costs time, and nobody turns on the spot
const go=(p,tx,ty,v,dt,acc=17)=>{const dx=tx-p.x,dy=ty-p.y,d=hyp(dx,dy),w=d<.08?0:Math.min(v,d*6),wx=d?dx/d*w:0,wy=d?dy/d*w:0;let ax=wx-p.vx,ay=wy-p.vy;const a=hyp(ax,ay),m=acc*(p.acc||1)*dt;if(a>m){ax*=m/a;ay*=m/a}p.vx+=ax;p.vy+=ay;p.x+=p.vx*dt;p.y+=p.vy*dt;const s=hyp(p.vx,p.vy);if(s>.6){p.fx=p.vx/s;p.fy=p.vy/s}};
const dist=(a,b)=>hyp(a.x-b.x,a.y-b.y);
// one step of a receiver's route
function route(p,P,t,dt){const r=p.route;if(!r||p.stay||!r.p.length)return go(p,p.x,p.y,0,dt);if(t<(r.wait||0))return go(p,p.x0,p.y0-.2,1.5,dt);
 if(p.leg>=r.p.length){if(r.stop){go(p,p.x,p.y,0,dt,22);const q=P.QB;p.fx=(q.x-p.x)/(dist(p,q)||1);p.fy=(q.y-p.y)/(dist(p,q)||1);return}p.leg=r.p.length-1}
 const w=r.p[p.leg],tx=clamp(p.x0+w[0]*p.out,-SIDE+.9,SIDE-.9),ty=Math.min(p.y0+w[1],P.o.goal===false?999:109);const last=p.leg===r.p.length-1;
 if(!r.stop&&last&&hyp(tx-p.x,ty-p.y)<1){p.sit=1;go(p,p.x,p.y,0,dt,20);return}   // out of room: he settles down and waits
 go(p,tx,ty,p.spd,dt,last&&r.stop?21:17);if(hyp(tx-p.x,ty-p.y)<(r.stop&&last?.35:.75))p.leg++}
// where he will be a moment from now if he keeps running his route
export function ahead(P,k,T){const p={...P[k]};for(let t=0;t<T;t+=1/40)route(p,P,P.t+t,1/40);return p}
// where to throw it so that he runs onto it: {x,y,T}
export function aimAt(P,k,pow,lead=[0,0]){const q=P.QB,v=ballSpeed(P,pow),p={...P[k]};let t=0;for(;t<4.2;t+=1/40){const d=hyp(p.x+lead[0]-q.x,p.y+lead[1]-q.y);if(d/v+.02<=t)break;route(p,P,P.t+t,1/40)}return {x:p.x+lead[0],y:p.y+lead[1],T:Math.max(.12,t),vx:p.vx,vy:p.vy}}
export const ballSpeed=(P,pow)=>(lerp(17.5,27,clamp(pow,0,1))+P.up.arm*.5)*(P.hurry?.88:1);
export const maxThrow=P=>56+P.up.arm*2.2;
// pow 0 (a touch pass with air under it) .. 1 (a bullet); lead: yards to move the ball from where he would run onto it
export function throwTo(P,k,pow,lead=[0,0]){if(P.phase!=='live'||P.play.run||P.QB.y>P.yl)return false;const q=P.QB,r=P[k];if(!r||r.stay)return false;const near=P.P.some(d=>d.s==='D'&&dist(d,q)<1.5);P.hurry=near;let a=aimAt(P,k,pow,lead);
 if(near)a={...a,x:a.x+(q.x-a.x)*.035,y:a.y+(q.y-a.y)*.035};const run=hyp(q.vx,q.vy);if(run>3.5){a.x+=q.vx*.09;a.y+=q.vy*.06}      // hit as he throws it, or on the run: it drifts, always the same way
 const D0=hyp(a.x-q.x,a.y-q.y),mx=maxThrow(P);if(D0>mx){a.x=q.x+(a.x-q.x)*mx/D0;a.y=q.y+(a.y-q.y)*mx/D0}
 P.air={k,x0:q.x,y0:q.y,x:a.x,y:a.y,T:a.T,t:0,H:GYD*a.T*a.T/8,pow,lead,near};P.phase='air';P.carrier=null;P.ball.by=null;P.ev.push('throw');return true}
export function throwAway(P){if(P.phase!=='live'||P.play.run||Math.abs(P.QB.x-P.bx)<4.2)return false;end(P,'away');return true}
function end(P,k,x={}){if(P.res)return;P.phase='dead';P.res={k,y:P.carrier?P.carrier.y:P.ball.y,...x};P.ev.push(k)}
/* a tackle. The two of them go on together with the momentum they brought (their weights and their speeds), the tackler hangs on and drags, the
   runner drives his legs the way he is steered, and he is down when that is spent, when his legs are gone, or when enough of them have hold of
   him. The ball is marked where he got to, not where he was pushed back to */
function meet(P,c,d,inp){const z=dist(c,d)||.01,ux=(c.x-d.x)/z,uy=(c.y-d.y)/z,wx=d.vx-c.vx,wy=d.vy-c.vy,w=hyp(wx,wy)||.01,cl=wx*ux+wy*uy,off=Math.abs(ux*wy-uy*wx)/w*z,cs=hyp(c.vx,c.vy),mc=kg(c),md=kg(d),D1=Math.min(1,P.D),face=cs>1?-(ux*c.vx+uy*c.vy)/cs:0;/* 1: straight in front of him */
 if(P.jt>0&&P.mv==='truck'&&!d.beat&&face>.45){// pads down: he goes through a man he outweighs or outruns
  const p=mc*Math.max(0,-(c.vx*ux+c.vy*uy)),q=md*Math.max(0,d.vx*ux+d.vy*uy)*lerp(.55,.95,D1);d.beat=1;if(p>q){d.stun=9;d.out=1;const k=(mc*cs-q*.35)/(mc+md*.35)/Math.max(1,cs);c.vx*=clamp(k,.45,.9);c.vy*=clamp(k,.45,.9);d.vx=-ux*0+c.vx*.8;d.vy=c.vy*.8;P.broke=(P.broke||0)+1;P.ko=d.k;P.ev.push('trucked');return true}}
 // only an arm on him, and he is as big and going faster: it does not hold
 if(!(d.lng>0)&&!d.beat&&off>lerp(.80,.93,D1)&&cs>6&&mc>=md*.95&&z>.6){d.beat=1;d.stun=.5;c.vx*=.82;c.vy*=.82;P.broke=(P.broke||0)+1;P.ev.push('broke');return true}
 const f=md*Math.max(0,cl)/100,loose=!P.cov&&Math.abs(face)<.62&&(d.big?f>6.6:P.spr&&f>8.3);
 const vx=(mc*c.vx+md*d.vx)/(mc+md),vy=(mc*c.vy+md*d.vy)/(mc+md);P.wrap={by:[d.k],t:0,f,y:c.y,off:{[d.k]:[-ux*.62,-uy*.62]},cap:.31+.45*clamp(mc/md-.9,0,.5)+(P.jt>0&&P.mv==='truck'?.14:0)+P.up.legs*.015};c.vx=vx;c.vy=vy;d.lng=0;d.vx=vx;d.vy=vy;P.hv=[wx,wy];P.ev.push('hit');if(loose)fumble(P,c,d,ux*2.2+vx*.7,uy*2.2+vy*.7);return false}
function wrapped(P,c,dt,inp,di){const W=P.wrap;W.t+=dt;const v=hyp(c.vx,c.vy),n=W.by.length,l=hyp(inp.x||0,inp.y||0),dr=l>.2?(3.4*kg(c)/97+P.up.legs*.25)*Math.max(0,1-W.t*1.1)/n:0,dg=Math.min(v,(6.5+5*(n-1))*dt);
 if(v>.01){c.vx-=c.vx/v*dg;c.vy-=c.vy/v*dg}if(dr){c.vx+=inp.x/l*dr*dt;c.vy+=inp.y/l*dr*dt}c.x+=c.vx*dt;c.y+=c.vy*dt;W.y=Math.max(W.y,c.y);
 for(const k of W.by){const d=P[k],o=W.off[k];d.x+=(c.x+o[0]-d.x)*Math.min(1,dt*16);d.y+=(c.y+o[1]-d.y)*Math.min(1,dt*16);d.vx=c.vx;d.vy=c.vy}
 for(const d of P.P){if(d.s!=='D'||W.by.includes(d.k)||d.stun>0||held(d,P.t))continue;const z=dist(d,c);if(z>1||z<.01||di&&d.k===P.me&&W.t<.4)continue;/* (yours stays free for a moment, to go for the ball) */const m=kg(c)*n,k=kg(d);c.vx=(m*c.vx+k*d.vx)/(m+k);c.vy=(m*c.vy+k*d.vy)/(m+k);W.by.push(d.k);W.off[d.k]=[(d.x-c.x)/z*.66,(d.y-c.y)/z*.66];W.cap=Math.min(W.cap,W.t+.16);P.ev.push('pile')}
 if(c.y>=100)return end(P,'td');if(Math.abs(c.x)>SIDE-.15)return end(P,'oob',{y:W.y});if(W.t>.10&&hyp(c.vx,c.vy)<.9||W.t>W.cap)return down_(P,P[W.by[0]])}
// the ball comes out. It bounces the way a football does, and whoever gets to it first falls on it
function fumble(P,c,d,vx,vy){P.fb={x:c.x,y:c.y,h:1.1,vx,vy,vh:1.2,t:0,n:0,by:d.k,c:c.k};c.out=1;c.stun=9;P.carrier=null;P.wrap=null;P.ball.by=null;P.ev.push('fumble')}
function loose_(P,dt,di){const b=P.fb,B=P.ball;b.t+=dt;b.vh-=10.7*dt;b.h+=b.vh*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;if(b.h<.1){b.h=.1;if(b.vh<-1){b.n++;const s=Math.sin(b.x*7+b.y*5+b.n*2);b.vh*=-.5;b.vx=b.vx*.7+s*1.6;b.vy=b.vy*.7+Math.cos(b.x*5+b.n*3)*1.4}else{b.vh=0;const k=Math.exp(-dt*2.2);b.vx*=k;b.vy*=k}}B.x=b.x;B.y=b.y;B.h=b.h;
 if(Math.abs(b.x)>SIDE)return end(P,'fum',{rec:'O',y:clamp(b.y,1,99),oob:1});if(b.y>110||b.y<-10)return end(P,'fum',{rec:'D',y:b.y});
 let w=null,q=9;for(const p of P.P){if(p.out||p.stun>0){if(p.stun>0)p.stun-=dt;continue}if(p.by&&P.t<p.free){p.by.blk=null;p.by=null}p.blk=null;const z=hyp(b.x-p.x,b.y-p.y),me=di&&P.me===p.k&&hyp(di.x,di.y)>.15;if(me){const s=hyp(di.x,di.y);go(p,p.x+di.x/s*6,p.y+di.y/s*6,p.spd,dt,21)}else if(b.t>P.react&&z<14)go(p,b.x+b.vx*.2,b.y+b.vy*.2,p.spd*.95,dt,18);else go(p,p.x+p.vx,p.y+p.vy,hyp(p.vx,p.vy)*.95,dt);if(z<.65&&z<q){q=z;w=p}}
 if(w&&b.t>.35&&b.h<1){P.rec=w.k;return end(P,'fum',{rec:w.s,by:w.k,y:clamp(b.y,-5,110)})}if(b.t>6)end(P,'fum',{rec:'O',y:b.y})}
const down_=(P,by,o={})=>{const c=P.carrier,s=c===P.QB&&c.y<P.yl&&!P.play.run;const y=clamp((P.wrap?Math.max(P.wrap.y,c.y)+.2:c.y),-5,110);if(y>=100)return end(P,'td');if(y<=0)return end(P,'safety',{by});end(P,s?'sack':'tackle',{y,by:by&&by.k})};
/* inp: {x,y} the way the ball carrier (or the quarterback) is steered, -1..1, null for none; juke, dive: true on the step it is pressed */
export const moveOf=i=>{const x=Math.abs(i.x||0),y=i.y||0;return x>.42&&x>y*.75?'juke':y>.25?'stiff':'spin'};
// di: a defender you control yourself (P.me says which one): {x,y} where he runs, hit = he throws himself at the man, or fights off a block
export function step(P,dt,inp={},di=null){if(P.phase==='pre'||P.phase==='dead')return;P.t+=dt;const t=P.t,pl=P.play,B=P.ball,q=P.QB;
 // ---- the ball carrier
 if(pl.run&&!P.handed&&t>=pl.run){P.handed=1;P.carrier=P.B;B.by='B';P.ev.push('handoff');P.runT=t}
 const c=P.carrier;P.jt=Math.max(0,(P.jt||0)-dt);P.jcd=Math.max(0,(P.jcd||0)-dt);
 P.cov=!!(c&&inp.cover);
 // one move into another: a different one, a moment after the last, as long as he has the legs for it
 if(c&&inp.juke&&inp.mv&&P.jcd>0&&inp.mv!==P.mv&&t-(P.mt||-9)>.36&&c.en>.25){P.jcd=0;c.en-=.18;P.chain=(P.chain||0)+1;if(P.chain>1)P.ev.push('combo')}else if(P.jcd<=0)P.chain=0;
 if(c&&c===q&&!pl.run&&q.y<P.yl&&inp.pump&&(P.pcd||0)<=0)pump(P,inp.pump);P.pcd=Math.max(0,(P.pcd||0)-dt);
 if(c&&c===q&&inp.slide&&q.y>P.yl){P.slid=1;return down_(P,null)}
 if(c&&inp.juke&&P.jcd<=0&&!P.wrap&&!P.cov&&(c!==q||q.y>P.yl-9)){P.mt=t;const s=Math.sign(inp.sx||inp.x||(P.lastS=-(P.lastS||-1)));
  // which move: a cut to the side you are pushing, a stiff arm when you run straight at him (it doesn't work on a lineman or from
  // behind), a spin when you pull back or let go (slower, but it leaves him further behind)
  let k=P.mv=inp.mv||moveOf(inp);P.mvs=s;if(k==='stiff'&&!inp.mv&&P.P.some(d=>d.s==='D'&&d.pos!=='DL'&&d.y>c.y+.8&&dist(d,c)<3.2&&Math.abs(d.x-c.x)<1))k='hurdle';   // a man low and straight in front of him: over the top
  P.jcd=2.1-P.up.legs*.2+(k==='stiff'||k==='hurdle'?.3:0);P.jt=(k==='juke'?.34:k==='dead'?.30:k==='stiff'||k==='hurdle'?.44:k==='truck'?.55:.40)+P.up.legs*.02;if(k==='dead'){c.vx*=.4;c.vy*=.4}
  if(k==='juke')c.vx+=s*6.2;else if(k==='spin'){c.vx=c.vx*.72+s*2.4;c.vy*=.72}P.ev.push(k)}
 if(c&&inp.dive&&!P.wrap&&(c!==q||c.y>P.yl)&&!P.dv&&(!pl.run||P.handed)){P.dv=.32;P.ev.push('dive')}
 const user=!!(inp.x||inp.y);
 // flat out: faster in a straight line, slower to turn, and it does not last
 const spr=P.spr=!!(c&&inp.sprint&&c.en>.04&&!P.cov&&hyp(c.vx,c.vy)>3&&(c!==q||q.y>P.yl));for(const p of P.P)if(p!==c&&p.k!==P.me)p.en=Math.min(1,p.en+dt/6);if(c)c.en=clamp(c.en+(spr?-dt/4.5:dt/7),0,1);
 if(c&&P.wrap){wrapped(P,c,dt,inp,di);if(P.phase==='dead')return}
 else if(c){let sp=c.spd*(c===q?1:.9)*(spr?1.075:1)*(P.cov?.93:1)*(.94+.06*Math.min(1,c.en*4));
  if(P.dv){P.dv-=dt;c.x+=c.vx*dt*.8;c.y+=Math.max(4.6,c.vy*.8)*dt;if(c.y>=100)return end(P,'td');if(P.dv<=0){P.dv=0;return down_(P,null,{dive:1})}}
  else if(c===q&&!pl.run){if(user)go(c,c.x+inp.x*6,c.y+inp.y*6,sp*Math.min(1,hyp(inp.x,inp.y))*(q.y>P.yl?1:.86),dt,20);else if(!P.moved&&!pl.scr)go(c,P.bx,P.yl-7.4,4.2,dt,14);else if(pl.scr)go(c,P.bx,P.yl-8.8,4.4,dt,12);else go(c,c.x,c.y,0,dt,20);if(user)P.moved=1;c.fx=0;c.fy=1}
  else if(c===q)go(c,P.bx+(P.B.x-P.bx)*.12,P.yl-(pl.k==='draw'?6.2:5),3,dt);
  else if(user){const s=hyp(inp.x,inp.y);go(c,c.x+inp.x/s*6,c.y+inp.y/s*6,sp*lerp(.45,1,Math.min(1,s)),dt,P.jt>0?26:spr?13:19)}
  else if(pl.run&&t<P.runT+.7&&c===P.B)go(c,P.bx+pl.hole*P.dir,P.yl+2.5,sp*.92,dt);
  else go(c,clamp(c.x,-SIDE+1.5,SIDE-1.5),c.y+8,sp,dt);
  if(Math.abs(c.x)>SIDE-.15)return c===q&&c.y<P.yl&&!pl.run?end(P,'sack',{y:c.y,oob:1}):end(P,'oob',{y:Math.min(100,c.y)});
  if(c.y>=100)return end(P,'td');if(c===q&&q.y>P.yl&&!P.scr){P.scr=1;P.ev.push('scramble')}}
 else if(P.air)go(q,q.x,q.y,0,dt,20);
 if(pl.run&&!P.handed&&c===q)go(P.B,q.x+Math.sign(P.B.x-q.x)*.75,q.y+(pl.k==='draw'?.1:.5),pl.k==='draw'?1.9:5.4,dt);
 if(P.handed)go(q,q.x,P.yl-7,2,dt);
 // ---- receivers and blockers
 for(const k of ['X','Z','H','Y','B']){const p=P[k];if(p===P.carrier||pl.run&&k==='B')continue;
  if(P.air&&P.air.k===k){const a=P.air,l=a.T-a.t,d=hyp(a.x-p.x,a.y-p.y);go(p,a.x,a.y,l>.05?Math.min(p.spd*1.02,Math.max(d/l,1)):p.spd,dt,22);continue}
  if(p.blk){block(p,P,dt);continue}
  if(P.carrier&&P.carrier!==q||pl.run||p.rn==='stalk'){const cr=P.carrier&&P.carrier!==q?P.carrier:P.B;let best=null,bd=9;for(const d of P.P)if(d.s==='D'&&!d.by&&d.job!=='rush'){const z=dist(d,p);if(z<bd&&d.y>cr.y-2){bd=z;best=d}}if(best){go(p,lerp(best.x,cr.x,.25),lerp(best.y,cr.y,.25),p.spd*.85,dt);if(bd<1.1&&!best.blocked){best.by=p;best.free=99;best.e=null;best.blocked=1;p.blk=best}}else go(p,p.x,p.y+3,p.spd*.7,dt);continue}
  route(p,P,t,dt)}
 for(const k of ['LT','LG','C','RG','RT']){const p=P[k];if(p.blk)block(p,P,dt);else if(pl.scr&&t>.7){go(p,P.B.x+({C:.8,LG:-1.4,RG:2.6,LT:-3,RT:4.2}[k])*P.B.out,P.yl+(P.carrier===P.B?Math.max(3,P.B.y-P.yl+3.2):2.6),p.spd*1.35,dt);for(const d of P.P)if(d.s==='D'&&!d.by&&d.pos!=='DL'&&!d.blocked&&dist(d,p)<1.7){d.by=p;d.free=99;d.e=null;d.blocked=1;p.blk=d;break}}
  else if(p.help)go(p,p.k==='C'&&!pl.run?P.bx+(p.help.x-P.bx)*.35:p.help.x,p.k==='C'&&!pl.run?Math.min(p.help.y-.75,P.yl-1.6):p.help.y-1,3.5,dt);else go(p,p.x,pl.run?p.y+2:P.yl-2.4,2.5,dt)}
 // ---- the defence
 const cr=P.carrier&&(P.carrier!==q||P.scr)?P.carrier:null;
 for(const d of P.P){if(d.s!=='D')continue;if(P.wrap&&P.wrap.by.includes(d.k))continue;if(d.stun>0){d.stun-=dt;d.vx*=1-3*dt;d.vy*=1-3*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;continue}
  if(di&&P.me===d.k){d.lc=Math.max(0,(d.lc||0)-dt);
   if(d.lng>0){d.lng-=dt;d.x+=d.vx*dt;d.y+=d.vy*dt;if(d.lng<=0){d.lng=0;d.stun=d.big?1.15:.85;d.big=0;d.vx*=.3;d.vy*=.3}continue}
   const bl=d.by&&t<d.free&&!(P.air&&d.pos!=='DL');const u_=P.carrier,zz=u_?dist(u_,d):9,sd=di.mv==='L'?-1:di.mv==='R'?1:0;d.en=clamp(d.en+(di.sprint&&d.en>.04?-dt/4:dt/7),0,1);
   // past a blocker: he is always a little to one side of you. Go round the other side of him and he is beaten; go into him and he has you
   if(sd&&bl&&d.lc<=0){const lean=(d.by.x-d.x)*sd,e=d.e;d.lc=.45;if(e){const g=lean<-.03?1:lean<.10?.6:.15;e.grip*=1-.55*g;e.hit=.4;e.mine=sd;e.mt=.55;e.vl+=sd*(e.sg||1)*1.5*g}P.sw=sd;P.ev.push(lean<.10?'swim':'stuffed')}
   else if(sd&&d.lc<=0&&d.en>.08){d.lc=.55;d.en-=.10;d.vx+=sd*4.6;P.sw=sd;P.ev.push('cut')}
   // a hand in for the ball: it comes out if somebody else has him wrapped up, or in the middle of a move, unless he has two arms round it
   else if(di.mv==='strip'&&d.lc<=0&&!bl){d.lc=1;if(u_&&u_!==q&&zz<1.3&&!P.cov&&(P.wrap&&!P.wrap.by.includes(d.k)||P.jt>0)){fumble(P,u_,d,(d.x-u_.x)*1.5+u_.vx*.4,(d.y-u_.y)*1.5+u_.vy*.4);return}d.stun=.5;P.ev.push('reach');continue}
   if((di.hit||di.mv==='hit')&&d.lc<=0){d.big=di.mv==='hit'?1:0;if(bl){if(d.e){d.e.grip*=.62;d.e.hit=.3;d.e.vp+=.5}d.lc=.28;P.ev.push('shed')}else{const u=P.carrier||q,z=dist(u,d)||1,on=z<3.2,ux=on?(u.x+u.vx*.18-d.x)/z:d.fx,uy=on?(u.y+u.vy*.18-d.y)/z:d.fy,l=hyp(ux,uy)||1,v=Math.max(d.big?8.6:7.2,hyp(d.vx,d.vy)*1.05);d.lng=d.big?.24:.30;d.lc=1.2;d.vx=ux/l*v;d.vy=uy/l*v;P.ev.push('lunge');continue}}
   if(!bl&&hyp(di.x,di.y)>.15){if(d.by){d.by.blk=null;d.by=null}const s=hyp(di.x,di.y);go(d,d.x+di.x/s*6,d.y+di.y/s*6,d.spd*(di.sprint&&d.en>.04?1.1:1.02)*Math.min(1,s),dt,21);d.x=clamp(d.x,-SIDE,SIDE);d.y=clamp(d.y,-9,109);continue}}
  if(d.by&&(t<d.free)&&!(P.air&&d.pos!=='DL'))continue;if(d.by){d.by.blk=null;d.by=null}
  // (nobody reads a handoff the instant it happens: a linebacker needs about a quarter of a second to see it and get going)
  const read=pl.run?(P.handed?.06+.10*Math.min(1,P.D):9)+P.react*1.1+(d.job==='zone'&&d.deep?.35:0)+(pl.k==='draw'&&d.job!=='rush'?.25:0):P.react;
  if(cr&&t>(P.runT||P.catchT||P.scrT||(P.scrT=t))+read-(pl.run?0:0)&&(!pl.run||P.handed)){pursue(d,cr,P,dt);continue}
  if(P.air&&d.job!=='rush'){const a=P.air,mine=d.who===a.k;if(a.t>P.brk*(mine?.7:1)){const dd=hyp(a.x-d.x,a.y-d.y),l=Math.max(.05,a.T-a.t);if(mine||dd<d.spd*l+2.5){go(d,a.x,a.y,Math.min(d.spd,dd/l*1.06+1),dt,18);continue}}}
  if(pl.run&&!P.handed&&d.job!=='rush'){go(d,d.x,d.y+(d.deep?.6:0),2,dt);continue}
  if(d.job==='rush'){const tg=P.carrier||q;if(pl.scr&&tg!==q&&0)continue;go(d,tg.x+tg.vx*.12,tg.y+tg.vy*.12,d.pos==='DL'?d.spd:d.spd*.98,dt,14);continue}
  if(d.bite>0){d.bite-=dt;const r=P[d.bk];go(d,r.x+(d.x-r.x)*.4,Math.max(P.yl,Math.min(d.y-.4,r.y+1)),d.spd*.8,dt,20);continue}
  const bite=pl.pa&&d.pos==='LB'&&t<.95||pl.pa&&d.k==='SS'&&P.show!==2&&t<.8;if(bite){go(d,P.bx,P.yl+1.8,5,dt);continue}
  if(d.job==='man'){const r=P[d.who],H=r.hist||(r.hist=[]);const w=H.length?H[Math.max(0,H.length-1-Math.round(P.lag/dt))]:r;if(r.stay||pl.run){if(t>1.2)go(d,P.bx+(d.x-P.bx)*.8,P.yl+4,5,dt);continue}
   // he keeps his cushion while the receiver comes at him, gives it up slowly, and stays on the inside; every cut costs him his reaction time
   const C=clamp((d.y-r.y)*.8,.15,3.2),sd=Math.sign(r.x-P.bx||1);let ty=w.y+w.vy*P.lag*.92+C;let v=d.y>r.y+1.2?d.spd*.92:d.spd*1.02;
   if(w.vy>4.5&&d.y>w.y+w.vy*P.lag-.6){if(d.y-r.y-(w.vy*P.lag*1.1)<3.3){ty=d.y+4;v=d.y>r.y+1.4?w.vy*.96:d.spd}else ty=d.y-.1}   // he turns and runs with him before he is even
   else if(ty<d.y&&d.y>r.y&&t<.8)ty=d.y-.15;go(d,w.x+w.vx*P.lag*.85-sd*.45,ty,v,dt,19);continue}
  if(d.job==='zone'){let x=d.zx,y=d.zy;const th=[];for(const k of ['X','Z','H','Y','B']){const r=P[k];if(r.stay)continue;if(d.deep?Math.abs(r.x-d.zx)<d.zr&&r.y>P.yl+7:hyp(r.x-d.zx,r.y-d.zy)<d.zr)th.push(r)}
   if(d.deep){const dp=th.sort((a,b)=>b.y+b.vy*.4-a.y-a.vy*.4)[0];if(dp){y=Math.max(d.zy,dp.y+dp.vy*.35+3.2);x=lerp(d.zx,dp.x+dp.vx*.3,.68)}y=Math.min(y,108);if(P.o.def!=='c0')go(d,x,y,Math.min(d.spd,t<.5?5.5:d.spd),dt,16)}
   else{const n=th.sort((a,b)=>hyp(a.x-d.x,a.y-d.y)-hyp(b.x-d.x,b.y-d.y))[0];if(n&&t>.7){x=lerp(d.zx,n.x+n.vx*.12,lerp(.45,.72,Math.min(1,P.D)));y=lerp(d.zy,n.y+.6,lerp(.45,.72,Math.min(1,P.D)))}go(d,x,Math.min(y,108),t<.35?4:d.spd*.92,dt,15);if(t>.9){const s=dist(d,q)||1;d.fx=(q.x-d.x)/s;d.fy=(q.y-d.y)/s}}}}
 for(const k of ['X','Z','H','Y','B']){const p=P[k];(p.hist||(p.hist=[])).push({x:p.x,y:p.y,vx:p.vx,vy:p.vy});if(p.hist.length>60)p.hist.shift()}
 // nobody stands inside anybody else
 for(let i=0;i<P.P.length;i++)for(let j=i+1;j<P.P.length;j++){const a=P.P[i],b=P.P[j];if(a===P.carrier||b===P.carrier)continue;const dx=b.x-a.x,dy=b.y-a.y,d=hyp(dx,dy),m=a.s===b.s?.8:.62;if(d<m&&d>1e-4){const u=(m-d)*.5*(a.s!==b.s?.5:.8);a.x-=dx/d*u;a.y-=dy/d*u;b.x+=dx/d*u;b.y+=dy/d*u}}
 {const c=P.carrier;if(c&&!P.wrap&&!(c===q&&!P.scr))for(const p of P.P){if(p===c||p.out||p.s==='D'&&!held(p,t))continue;const dx=c.x-p.x,dy=c.y-p.y,d=hyp(dx,dy);if(d<.65&&d>1e-3){c.x+=dx/d*(.65-d)*.8;c.y+=dy/d*(.65-d)*.8;const v=(c.vx*dx+c.vy*dy)/d;if(v<0){c.vx-=v*dx/d*.3;c.vy-=v*dy/d*.3}}}}
 // ---- tackles
 if(P.carrier&&!P.dv&&!P.wrap){const cc=P.carrier;if(!(cc===q&&pl.run))for(const d of P.P){if(d.s!=='D'||d.stun>0||held(d,t)){d.on=0;continue}const z=dist(d,cc),pk=cc===q&&!P.scr;
   d.on=!pk&&z<1.75?(d.on||0)+dt:Math.max(0,(d.on||0)-dt*2);                       // on his heels long enough, he dives and gets an ankle
   if(z<(d.lng>0?1.45:pk?.85:1)||d.on>P.leg_){d.on=0;
   if(P.jt>0&&!d.beat&&P.mv!=='truck'&&!(P.mv==='stiff'&&(d.pos==='DL'||d.y<cc.y-.35))){d.stun=lerp(.85,.5,Math.min(1,P.D))*(P.mv==='spin'?1.25:P.mv==='stiff'||P.mv==='dead'?.85:1);d.beat=1;P.broke=(P.broke||0)+1;P.ev.push('broke');cc.vx*=.93;cc.vy*=.93;continue}
   if(pk)return down_(P,d);if(meet(P,cc,d,inp))continue;break}}}
 if(P.fb){loose_(P,dt,di);return}
 // ---- the ball
 if(P.air){const a=P.air;a.t+=dt;
  // a third of a second out he knows whether his feet will get him there; if not, he lays out for it, and he is down where he lands
  if(a.dive==null&&a.T-a.t<.36){const r=P[a.k],l=a.T-a.t;a.dive=hyp(r.x+r.vx*l-a.x,r.y+r.vy*l-a.y)>1.3&&hyp(r.vx,r.vy)>4?1:0}
const s=Math.min(1,a.t/a.T);B.x=lerp(a.x0,a.x,s);B.y=lerp(a.y0,a.y,s);B.h=lerp(2.05,1.25,s)+4*a.H*s*(1-s);
  // on its way: a defender in the lane who has had time to react gets a hand on a low ball
  if(a.t>P.react+.1&&s<.93&&B.h<2.65)for(const d of P.P)if(d.s==='D'&&d.pos!=='DL'&&!d.stun&&hyp(d.x-B.x,d.y-B.y)<.55+Math.min(1,P.D)*.2){const clean=d.fy<0||d.job==='man'&&d.who!==a.k;return end(P,clean&&a.t>P.react+.28?'int':'pbu',{by:d.k,lane:1,y:d.y})}
  if(s>=1){const r=P[a.k];let dd=9,by=null;for(const d of P.P)if(d.s==='D'&&!(d.stun>0)){const z=hyp(d.x-a.x,d.y-a.y);if(z<dd){dd=z;by=d}}const dr=hyp(r.x-a.x,r.y-a.y),rr=1.12+P.up.hands*.05,mg=dd-dr;a.dr=dr;a.dd=dd;
   if(Math.abs(a.x)>SIDE-.25&&Math.abs(r.x)>SIDE-.2||a.y>109.8)return end(P,'inc',{why:'oob',x:a.x,y:a.y});
   if(dr>rr){if(dd<.62&&dr>dd+.6)return end(P,'int',{by:by.k,y:a.y});return end(P,'inc',{why:hyp(a.x-a.x0,a.y-a.y0)>hyp(r.x-a.x0,r.y-a.y0)?'long':'short'})}
   if(dd<.95&&mg<-.45+Math.min(1.15,P.D)*.1)return end(P,'int',{by:by.k,y:a.y});
   if(dd<.9+Math.min(1,P.D)*.2&&mg<-.12+Math.min(1,P.D)*.4-P.up.hands*.05)return end(P,'pbu',{by:by.k});
   P.air=null;P.done={dr,dd,by:by&&by.k,air:a.y-P.yl,k:a.k,t:a.t,near:a.near,pow:a.pow};P.carrier=r;P.phase='live';B.by=a.k;P.catchT=t;r.vx*=.72;r.vy*=.72;P.ev.push('catch');if(r.y>=100)return end(P,'td');if(a.dive)return end(P,'tackle',{y:clamp(r.y,1,99),laid:1})}}
 const h=P.carrier;if(h){B.x=h.x;B.y=h.y;B.h=1.1}}
// a pump fake at a receiver (the one the stick points at): whoever is watching him takes a step up. Each of them only falls for it once
function pump(P,to){const q=P.QB;let b=null,v=-9;for(const k of ['X','Z','H','Y','B']){const r=P[k];if(r.stay)continue;const d=dist(r,q)||1,s=to.x||to.y?((r.x-q.x)*to.x+(r.y-q.y)*to.y)/d:-Math.abs(r.x-q.x)/d;if(s>v){v=s;b=r}}if(!b)return;P.pcd=1.5;P.pmp=b.k;P.ev.push('pump');
 for(const d of P.P){if(d.s!=='D'||d.job==='rush'||d.bt||d.deep&&dist(d,b)>9)continue;if(d.who===b.k||d.job==='zone'&&dist(d,b)<7.5){d.bt=1;d.bk=b.k;d.bite=lerp(.55,.26,Math.min(1,P.D))}}}
const SETS={LT:2.7,RT:2.7,LG:2.1,RG:2.1,C:1.9};
const shed=(p,d,P)=>{if(d.by===p){d.by=null;d.free=P.t;d.beatT=P.t}p.blk=null;d.e=null};
function block(p,P,dt){const d=p.blk,t=P.t;if(!d||d.by!==p||t>d.free||d.stun>0){if(d&&d.by===p)d.by=null;p.blk=null;return}if(d.let&&t>d.let)return shed(p,d,P);      // (a screen lets them come)
 const run=P.play.run,q=P.QB,gap=dist(p,d),cr=P.carrier&&P.carrier!==q?P.carrier:run?P.B:q,open=run||cr!==q;
 // where the defender wants to be: at the passer, or in front of the runner
 const lx=open?(!run||P.handed||cr!==P.B?cr.x+cr.vx*.35:P.bx+P.play.hole*(P.dir||1)*.7):q.x,ly=open?Math.min(cr.y+cr.vy*.3,d.y-1.2):q.y;
 if(!d.e){      // not in reach of each other yet
  if(run&&gap<1.35&&!p.hitB){p.hitB=1;const v=hyp(p.vx,p.vy),k=kg(p)/kg(d),tw=((d.x-p.x)*p.vx+(d.y-p.y)*p.vy)/(gap*v||1);if(v>5.1&&k>1.28&&tw>.93&&hyp(d.vx,d.vy)<3.2){d.stun=9;d.out=1;d.by=null;p.blk=null;d.vx=p.vx*.8;d.vy=p.vy*.8;P.ko=d.k;P.ev.push('pancake');return}}
  if(gap>1.15){const s=hyp(q.x-d.x,q.y-d.y)||1;
   if(open){const tx=lerp(d.x,cr.x,.12),ty=lerp(d.y,cr.y,.1);go(p,p.pull&&t<.55?P.bx+P.dir*3.2:tx,p.pull&&t<.45?P.yl-2.2:ty,p.spd*(p.pos==='OL'?1.15:.85),dt);if(d.pos==='DL')go(d,p.x+(d.x-p.x)*.6,P.yl+.6,3,dt);else if(t>(P.play.run||0)+P.react){pursue(d,cr,P,dt);if((d.y<p.y-.9||dist(d,cr)<1.3)&&gap>1.5)shed(p,d,P)}else go(d,d.x,d.y,0,dt)}
   else{const ed_=d.k==='D1'||d.k==='D4',ln=d.pos==='DL'&&d.y>P.yl-1.6;/* each keeps his lane: the ends upfield and round, the tackles straight at the guard */go(d,ln?P.bx+Math.sign(d.x-P.bx)*(ed_?4.3:1.5):q.x,ln?P.yl-3.2:q.y,d.spd*(d.pos==='DL'?.8:.95),dt,14);let ty=d.y+(q.y-d.y)/s*.9,tx=d.x+(q.x-d.x)/s*.9,v=p.spd*(p.pos==='OL'?.9:1);
    // the pocket: he does not go out to meet him. He gives ground at the snap, tackles deepest, stays on the line from his man to the passer, and sets his feet there
    if(p.pos==='OL'&&d.y>P.yl-SETS[p.k]-.6){const y=Math.min(ty,P.yl-SETS[p.k]),u=clamp((d.y-y)/Math.max(.5,d.y-q.y),0,1);tx=d.x+(q.x-d.x)*u+(p.k==='LT'?-.35:p.k==='RT'?.35:0);ty=y;v=Math.min(v,3.5)}go(p,tx,ty,v,dt);if(dist(d,q)<dist(p,q)-.35&&gap>1.3)shed(p,d,P)}
   return}
  const s1=hyp(lx-d.x,ly-d.y)||1,ux=(lx-d.x)/s1,uy=(ly-d.y)/s1;engage(p,d,P,clamp((d.x-p.x)*-uy+(d.y-p.y)*ux,-.4,.4));;if(!open)d.e.t=.35/* (he had this long to look at him on the way in) */}
 const e=d.e,s=hyp(lx-d.x,ly-d.y)||1,ux=(lx-d.x)/s,uy=(ly-d.y)/s,nx=-uy,ny=ux;e.sg=nx>=0?1:-1;
 // help: another blocker close enough to have a hand on him, and on which side of him
 let help=0,hs=0;for(const h of P.P)if(h.s==='O'&&h!==p&&h.help===d&&hyp(h.x-d.x,h.y-d.y)<1.75){help=kg(h);hs=Math.sign((h.x-d.x)*nx+(h.y-d.y)*ny)||1}
 // which way he wants: his own plan against a passer; toward the runner's side once he knows where that is; or the way you push him
 let want=0;if(e.mt>0){e.mt-=dt;want=e.mine*e.sg}else if(open&&(!run||P.handed)&&t>(P.runT||0)+P.react*.6){const w=(cr.x+cr.vx*.4-d.x)*nx+(cr.y+cr.vy*.4-d.y)*ny;want=Math.abs(w)>.35||s<2?Math.sign(w):0}
 const past=contest(d,dt,{ma:kg(p),mb:kg(d),run:open?1:0,help,hs,want});
 // the runner is beside him: he leaves the block and reaches, as soon as his hands are free enough to
 if(open&&(!run||P.handed)&&dist(d,cr)<1.15)e.off=(e.off||0)+dt*(1.35-e.grip);
 if(past||e.off>.26){d.vx=ux*1.6+nx*e.vl;d.vy=uy*1.6+ny*e.vl;p.vx=p.vy=0;if(!open)P.beat=(P.beat||0)+1;return shed(p,d,P)}
 // they move as one: with the push, and to the side the defender is working toward; the blocker is where he has managed to stay
 const give=open?0:lerp(.42,.60,Math.min(1,P.D)),drift=open?.45:.30,vx=ux*(e.vp+give)+nx*e.vl*drift,vy=uy*(e.vp+give)+ny*e.vl*drift;d.x+=vx*dt;d.y+=vy*dt;d.vx=vx;d.vy=vy;
 const tx=d.x+ux*.80-nx*e.lat,ty=d.y+uy*.80-ny*e.lat,k=Math.min(1,dt*9);p.x+=(tx-p.x)*k;p.y+=(ty-p.y)*k;p.vx=vx;p.vy=vy;const g=hyp(d.x-p.x,d.y-p.y)||1;p.fx=(d.x-p.x)/g;p.fy=(d.y-p.y)/g;d.fx=-p.fx*.7+ux*.3;d.fy=-p.fy*.7+uy*.3}
function pursue(d,c,P,dt){const rx=c.x-d.x,ry=c.y-d.y,z=hyp(rx,ry),v2=d.spd*d.spd-c.vx*c.vx-c.vy*c.vy,b=rx*c.vx+ry*c.vy;   // the angle that cuts him off
 let l;if(Math.abs(v2)<1e-3)l=z/d.spd;else{const q=b*b+v2*z*z;const u=q<0?[]:[(b+Math.sqrt(q))/v2,(b-Math.sqrt(q))/v2].filter(x=>x>0);l=u.length?Math.min(...u):1.6}l=Math.min(l,1.8);
 const slow=d.deep&&z<5&&d.y>c.y?.75:1;go(d,clamp(c.x+c.vx*l,-SIDE,SIDE),c.y+c.vy*l,d.spd*slow,dt,20)}
// ---------------------------------------------------------------- a drive: downs, distance and the clock
export const FG=yl=>Math.round(100-yl+17);
export function drive(o={}){return {yl:o.yl??25,down:1,dist:Math.min(10,100-(o.yl??25)),bx:o.bx??0,clock:o.clock??null,n:0,over:null,pts:0}}
// take the result of a play into the drive. Gives back a short line for the banner
// where the other side takes over: after a score, a punt, a missed kick, an interception or a stop on fourth down
export function handover(d,P){const k=d.over;if(k==='td'||k==='fg')return 30;if(k==='punt'){const y=100-(d.yl+44);return y<=0?20:Math.max(y,4)}if(k==='miss')return Math.max(20,100-(d.yl-7));if(k==='int'||k==='fum'){const y=100-(P&&P.res&&P.res.y!=null?P.res.y:d.yl);return y<=1?20:clamp(Math.round(y),1,99)}if(k==='safety')return 40;return clamp(100-d.yl,1,99)}
// how often a kicker makes it, by distance (the majors' own rates: nearly all inside 35 yards, about six in ten from 55)
export const fgRate=y=>clamp(1/(1+Math.exp((y-60.5)/8.2)),0,.985);
// what the computer's coach does on fourth down
export const fourth=(d,need=0,last=false)=>{const y=FG(d.yl);if(last&&need>0&&(need>3||y>58))return 'go';if(y<=54&&!(d.dist<=1&&d.yl<97&&d.yl>60&&d.n%2))return 'fg';if(d.dist<=2&&d.yl>48)return 'go';return 'punt'};
export function callOffence(rnd,d,{need=0,last=false}={}){const w={quick:3,mid:3,deep:1.6,run:3.4};if(d.down>=3&&d.dist>=6){w.run=.5;w.mid=5;w.deep=2.2}else if(d.dist<=2){w.run=5;w.deep=.7}else if(d.down===2&&d.dist>=9)w.run=2;if(d.yl>88)w.deep=0;if(last&&need>0){w.run*=.35;w.deep*=1.5}let t=0;for(const k in w)t+=w[k];let u=rnd()*t,ty='mid';for(const k in w){u-=w[k];if(u<=0){ty=k;break}}const c=PLAYS.filter(p=>p.t===ty);return c[Math.floor(rnd()*c.length)].k}
export function after(d,P){const r=P.res,was=d.yl,k=r.k,g=[ 'inc','pbu','away'].includes(k)?0:Math.round(r.y-was);d.n++;d.gain=g;
 if(d.clock!=null){d.clock-=P.t;const stop=['inc','pbu','away','oob','td','int'].includes(k);d.stop=stop;if(!stop)d.clock-=Math.min(d.hurry??13,Math.max(0,d.clock))}
 if(k==='td'){d.over='td';d.pts=7;return}if(k==='int'){d.over='int';return}if(k==='fum'){if(r.rec==='D'){d.over='fum';return}if(r.y>=100){d.over='td';d.pts=7;return}if(r.y<=0){d.over='safety';d.pts=-2;return}}if(k==='safety'){d.over='safety';d.pts=-2;return}
 if(!['inc','pbu','away'].includes(k)){d.yl=clamp(Math.round(r.y),1,99);const x=P.carrier?P.carrier.x:P.ball.x;d.bx=clamp(x,-HASH,HASH);d.dist-=g}
 if(d.dist<=0||d.yl-was>=99){d.down=1;d.dist=Math.min(10,100-d.yl);d.first=true}else{d.first=false;d.down++;if(d.down>4){d.over='downs';return}}
 if(d.clock!=null&&d.clock<=0)d.over='time'}
// a steady player, for the tests and the attract mode: waits for someone to come open, throws away from the defender, runs to space.
// react: seconds before he acts on what he sees
export function bot(P,mem,dt,o={}){const inp={x:0,y:0},q=P.QB,rt=o.react??.3;if(P.phase==='live'&&P.carrier===q&&!P.play.run){
  let near=9;for(const d of P.P)if(d.s==='D'&&!(d.by&&P.t<d.free))near=Math.min(near,dist(d,q));
  if(P.t>.75&&!P.scr){let best=null,bs=-9;for(const k of ['X','Z','H','Y','B']){const r=P[k];if(r.stay||P.play.scr&&k!=='B')continue;if(r.route.wait&&P.t<r.route.wait+.25)continue;for(const pw of [.15,.75]){const a=aimAt(P,k,pw);if(Math.abs(a.x)>SIDE-1||a.y>109||a.y<P.yl-6||hyp(a.x-q.x,a.y-q.y)>maxThrow(P)-2)continue;let m=9;for(const d of P.P)if(d.s==='D'){const u=hyp(d.x+d.vx*Math.min(.3,a.T)-a.x,d.y+d.vy*Math.min(.3,a.T)-a.y)-Math.max(0,a.T-.5)*8*.95;m=Math.min(m,u);
     const L=hyp(a.x-q.x,a.y-q.y),s=clamp(((d.x-q.x)*(a.x-q.x)+(d.y-q.y)*(a.y-q.y))/(L*L),0,1);if(d.pos!=='DL'&&s>.15&&s<.9){const h=lerp(2.05,1.25,s)+GYD*a.T*a.T/2*s*(1-s);if(h<2.8&&hyp(q.x+(a.x-q.x)*s-d.x,q.y+(a.y-q.y)*s-d.y)<1.1)m=Math.min(m,-.5)}}
     const nz=o.noise?(mem.nz=mem.nz||{},mem.nz[k]=mem.nz[k]??(o.rnd()-.5)*2*o.noise):0;m+=nz;const sc=Math.min(m,2.5)+clamp(a.y-P.yl,-3,22)*.075;if(m>(near<2?-.1:.55)&&sc>bs){bs=sc;best=[k,pw]}}}
   if(best){mem.w=(mem.w||0)+dt;if(mem.w>=rt||near<1.7){inp.throw=best;return inp}}else mem.w=0;
   if(near<2.2||P.t>3.8){inp.x=Math.sign(q.x-P.bx||1);inp.y=P.t>3.2?1:.15;if(Math.abs(q.x-P.bx)>5&&near<1.8&&P.t>3)inp.away=true;if(near<1.2){inp.juke=true;inp.mv='juke'}}}
  if(P.scr){inp.y=1}}
 else if(P.carrier&&P.carrier!==q){const c=P.carrier;let bx=0,bv=-1e9;for(const a of [-1.1,-.6,-.25,0,.25,.6,1.1]){const ux=Math.sin(a),uy=Math.cos(a);let v=uy*3;for(const d of P.P){if(d.s!=='D'||d.stun>0||d.by&&P.t<d.free-.15)continue;const z=hyp(c.x+ux*2.6-d.x-d.vx*.25,c.y+uy*2.6-d.y-d.vy*.25);v-=4.5/Math.max(.4,z*z*.35)}if(Math.abs(c.x+ux*4)>SIDE-.8)v-=6;if(v>bv){bv=v;bx=a}}
  mem.a=lerp(mem.a||0,bx,Math.min(1,dt/(rt*.7)));inp.x=Math.sin(mem.a);inp.y=Math.cos(mem.a);let n=9;for(const d of P.P)if(d.s==='D'&&!(d.by&&P.t<d.free)&&!(d.stun>0))n=Math.min(n,dist(d,c));let two=0,fr=null;for(const d of P.P)if(d.s==='D'&&!(d.by&&P.t<d.free)&&!(d.stun>0)){const z=dist(d,c);if(z<3.2)two++;if(z<2&&d.y>c.y+.7)fr=d}
  inp.sprint=n>4.5;{const cr=o.care??1;inp.cover=two>1&&cr>.5||!!P.wrap&&P.wrap.t>.34-.24*cr}if(!inp.cover&&n<1.6&&P.jcd<=0&&(!o.rnd||o.rnd()<.03)){inp.juke=true;inp.mv=fr&&kg(c)>kg(fr)*1.02&&fr.pos!=='LB'?'truck':(P.jn=(P.jn||0)+1)%4===3?'spin':'juke';if(inp.mv==='truck'){inp.x*=.3;inp.y=1}}}
 return inp}
// their offence against your defence, by level: your men are quicker to the ball at the low levels, and their quarterback sees it later
export const foe=D=>({D:lerp(1,.55,Math.min(1.1,D)),react:lerp(.62,.40,Math.min(1,D)),noise:lerp(1.35,.72,Math.min(1,D))});
