// A basketball player's body and the ball in his hands, for one on one (oneone.js) and three on three (halfcourt.js): recorded dribbles,
// moves, slides and jump shots, with the finishes at the rim worked out by his hands. The rules tell it where he is and what he is doing.
import {THREE,setPose,SND,clamp,lerp} from './core.js';
import {offLegs,clearOf} from './contact.js';
const RIM=3.048,V=(x,y,z)=>new THREE.Vector3(x,y,z),UP=V(0,1,0),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
/* C: {g() the match, ball, fly() the shot in the air, shot(p) his shot or null, legs(p) whose legs the dribble goes round, style(p,kind)} */
// a step once begun is finished: which way he slides, or whether he walks or runs, does not change its mind more than three or four times a second
export const steady=(p,slot,k,dt,hold=.28)=>{const o=(p._st||(p._st={}))[slot]||(p._st[slot]={k,t:0});o.t+=dt;if(k!==o.k&&o.t>hold){o.k=k;o.t=0}return o.k};
export function rig(C){const ball=C.ball;
 const up=p=>{const s=C.shot(p);p.st=s.kind;p.x_=null;p.bf=null;p.gt=0;p.ft=0;p.kd='';p.mvT=0;p.a.play('idle',.1);if(s.kind==='jumper'){p.js=JS[style(p,s.st)]||JS.set;p.a.move(p.js[0],{at:p.js[1],rate:0,hold:true,root:.2,fade:.20})}
  else{p.fs=s.st;p.hang=s.kind==='dunk'&&(s.st==='two'||s.st==='reverse')?.5:0;p.tw=0;p.lm='layup';p.a.move('layup',{at:-.62,rate:0,hold:true,root:0,fade:.12,skip:'arms'});SND.tone(200,.05,.05)}};
 const HOOP=V(0,RIM,0);const _w=V(0,0,0),_l=V(0,0,0),_r=V(0,0,0);
 // jump shots, each a different recorded one: [move, when it starts, when the ball goes (seconds before its key moment), how long after]
 // (all of them really leave the floor. The man who was filmed for the second waited with the ball over his eyes: T goes through that wait quickly, so ours
 // brings it up from his waist, dips and rises in one movement)
 const T1=[[0,-.76],[1,-.10]],T2=[[0,-1.28],[.42,-.86],[.70,-.30],[1,-.02]],T3=[[0,-1.12],[.36,-.86],[.68,-.30],[1,-.02]],along=(T,u)=>{let i=1;while(i<T.length-1&&u>T[i][0])i++;const a=T[i-1],b=T[i];return lerp(a[1],b[1],(u-a[0])/(b[0]-a[0]))};
 const JS={set:['jumper',-.76,T1,.62],set2:['jumper2',-1.28,T2,.6],pull:['jumper2',-1.12,T3,.6],pull2:['jumper',-.72,T1,.6],fade:['jumper2',-1.12,T3,.6]};
 const style=C.style;
 // going up to block it: out of his knees with one hand after the ball and the other arm down for balance, the legs trailing, and into his knees again as he lands
 const leap=(a,J)=>{const s=clamp(J/.24,0,1),dn=clamp((J-.62)/.38,0,1),h=s*s*(3-2*s)-.45*dn*dn,k=Math.max(1-J/.10,(J-.90)/.10,0),t=Math.sin(Math.PI*clamp(J,0,1));
  setPose(a,{Spine:[.05*h,1,.10+.22*k],Head:[0,1,-.06],hR:[-.16,lerp(1.35,2.36,h),lerp(.42,.36,h)],hL:[.42,lerp(1.05,1.36,h),.30],eR:[-1,.0,.1],eL:[.9,-.6,-.2],upR:[0,.1,-1],gR:0,gL:.2,RightUpLeg:[-.12,-1,.06+.62*k+.05*t],RightLeg:[0,-1,-.10-.52*t-.55*k],LeftUpLeg:[.14,-1,.02+.62*k+.34*t],LeftLeg:[0,-1,-.10-.74*t-.55*k]},1)};
 // the flight of a dribble: from where the hand let it go, off the floor, up into the hand that is waiting for it. u runs 0..1
 const hop=(u,y0,y1)=>u<.5?lerp(y0,.12,(u*2)*(.62+.38*u*2)):lerp(.12,y1,(u*2-1)*(1.38-.38*(u*2-1)));
 const bone=(a,n,v)=>a.bones[n].getWorldPosition(v),palm=(a,R_,v)=>{bone(a,R_?'RightHandMiddle1':'LeftHandMiddle1',v);return v};
  const man=(p,b,o,off,dt,t)=>{const g=C.g(),fly=C.fly();p.lk=p.lk||V(0,1,0);const a=p.a,sp=Math.hypot(b.vx,b.vz),s=C.shot(p),shooting=off&&s&&!g.res||off&&p.st;const rim=Math.atan2(-b.x,-b.z);let want=off?(sp>1.1?Math.atan2(b.vx,b.vz):rim):Math.atan2(o.x-b.x,o.z-b.z);
  // he keeps his chest toward the rim as he slides sideways, and never turns his back
  if(off){want=rim+clamp(wrap(want-rim),-1.0,1.0);if(shooting)want=rim;else if(b.post)want=rim+(g.hand>0?-1:1)*2.45}
  // a defender who has to run opens his hips to where he is going
  else if(sp>1.2&&b.air<0&&!(b.stun>0)){const go=Math.atan2(b.vx,b.vz),d=wrap(go-want),sd=d>0?1:-1,slip=want+wrap(go-sd*1.35-want);want+=clamp(wrap(slip-want),-.75,.75)}
  p.nt=Math.max(0,(p.nt||0)-dt);const tr=(off?6.5:9)*(p.nt>0?.5:1);/* (he has only just got it: he gathers it before he turns) */p.yaw+=clamp(wrap(want-p.yaw),-dt*tr,dt*tr);const fx=Math.sin(p.yaw),fz=Math.cos(p.yaw),fw=b.vx*fx+b.vz*fz,lt=b.vx*fz-b.vz*fx;   // speed ahead and to his left
  let y=0,turn=0;p.x=b.x;p.z=b.z;a.lookK=1;touch(p,b,o,off,dt);
  if(off&&p.st==='jumper'){const M=a.mv,J=p.js;if(M&&s&&M.name===J[0]){const u=clamp(s.t/s.need,0,1);if(!s.done)M.t=Math.max(0,M.m.key/M.m.fps+along(J[2],u));else if(M.hold){M.hold=false;M.rate=1;M.end=M.m.key/M.m.fps+J[3];M.fade=.22}setPose(a,{},0);
    if(s.st==='fade'){p.fd=lerp(p.fd||0,s.done&&s.t>s.need+.35?0:.24,1-Math.exp(-dt*6))}}else if(!M||M.out)p.st=''}
  else if(off&&(p.st==='layup'||p.st==='dunk'))y=finishAt(p,b,s,dt);
  else if(!off&&b.air>=0){const J=clamp(b.air/.70,0,1);y=.52*4*J*(1-J);if(a.mv&&!a.mv.out)a.moveOut(.08);a.play('idle',.08);leap(a,J);a.rate=24}
  else if(p.cel){if(a.mv&&!a.mv.out)a.moveOut(.25);a.play('idle',.2);a.rate=9;setPose(a,'celebrate',1)}
  else if(off&&!g.res&&!(s&&s.done)&&!(g.shot&&g.shot.done))handle(p,b,o,sp,fw,lt,dt,t);   // (once it has left his hands he stands and watches it)
  else if(!off&&!g.res){a.rate=14;const h=b.stun>0;
   if(h){if(a.mv&&!a.mv.out)a.moveOut(.1);a.play('idle',.12);const f=Math.sin(t*17)*.22;setPose(a,{Spine:[clamp(b.vx*.12,-.4,.4),1,.55],hR:[-.6,.95+f*.4,.2],hL:[.6,1.05-f*.4,.1],eR:[-1,-.4,-.4],eL:[1,-.4,-.4],RightUpLeg:[-.30,-1,.5+f],RightLeg:[-.04,-1,-.45],LeftUpLeg:[.30,-1,.4-f],LeftLeg:[.04,-1,-.45]},1)}
   else if(b.br>.05){if(a.mv&&!a.mv.out)a.moveOut(.12);a.play('idle',.14);const f=p.bmp||0;setPose(a,{Spine:[0,1,.16-.34*f],hR:[-.10,1.24,.28],hL:[.10,1.16,.30],eR:[-1,-.3,.1],eL:[1,-.3,.1],gR:.5,gL:.5,RightUpLeg:[-.36,-1,.30],RightLeg:[-.05,-1,-.34],LeftUpLeg:[.36,-1,.30],LeftLeg:[.05,-1,-.34]},1)}
   else if(b.kind==='lunge'&&b.busy>0){const L=lt>0,x=L?.62:-.62;a.gait(L?'slide_m':'slide',Math.max(sp,3),{max:2.4,fade:.07});if(a.mv)a.mv.skip=UPB;a.rate=26;setPose(a,{Spine:[L?.34:-.34,1,.42],[L?'hL':'hR']:[x,.92,.44],[L?'hR':'hL']:[L?-.42:.42,1.3,.12],eR:[-1,-.4,-.3],eL:[1,-.4,-.3],gR:0,gL:0},1)}
   else if(b.hu>0){if(sp>.7){a.gait(lt>0?'slide_m':'slide',Math.max(sp,1.5));if(a.mv)a.mv.skip=UPB}else{if(a.mv&&!a.mv.out)a.moveOut(.16);a.play('idle',.16)}a.rate=18;setPose(a,{Spine:[0,1,.06],hR:[-.20,2.18,.30],hL:[.24,2.06,.34],eR:[-1,.1,.2],eL:[1,.1,.2],upR:[0,.1,-1],upL:[0,.1,-1],gR:0,gL:0,...(sp>.7?{}:{RightUpLeg:[-.26,-1,.24],RightLeg:[-.03,-1,-.26],LeftUpLeg:[.26,-1,.24],LeftLeg:[.03,-1,-.26]})},1)}
   else if(steady(p,'go',sp>.7?1:0,dt,sp>1.3?0:.2)){// recorded defensive slides, to either side; flat out he turns and runs
    const w=steady(p,'d',fw>3.4&&fw>Math.abs(lt)*1.6?'sprint':lt>0?'slide_m':'slide',dt,.22);a.gait(w,w==='sprint'?sp:Math.max(sp,1.5));setPose(a,{},0)}
   else{if(a.mv&&!a.mv.out)a.moveOut(.22);a.play('idle',.16);const br=Math.sin(t*2.2)*.012,q=Math.sin(t*5)*.03;setPose(a,{Spine:[0,1,.44+br],Head:[0,1,.05],hR:[-.72,1.40+q,.30],hL:[.66,1.10-q,.46],eR:[-1,-.5,-.3],eL:[1,-.5,-.3],upR:[-.2,.3,-1],upL:[.2,.2,-1],gR:.08,gL:.08,RightUpLeg:[-.36,-1,.62+q],RightLeg:[-.04,-1,-.58],LeftUpLeg:[.36,-1,.62-q],LeftLeg:[.04,-1,-.58]},1)}}
  else{a.rate=9;if(a.mv&&!a.mv.out)a.moveOut(.3);if(sp>1.1)a.stride(sp,fw<-.4);else a.play('idle',.2);setPose(a,{Spine:[0,1,.12]},.6)}
  if(!(off&&p.st==='jumper'&&s&&s.st==='fade'))p.fd=lerp(p.fd||0,0,1-Math.exp(-dt*6));
  a.obj.position.set(b.x,y,b.z);a.obj.rotation.set(0,p.yaw+(p.tw||0),0);p.y=y;a.balance=y<.02;a.look=off?(s||g.res?HOOP:p.lk.set(o.x,1.5,o.z)):fly?ball.position:p.lk.set(o.x,1.25,o.z);if(off&&b.kind==='spin'||p.tw)a.look=null;a.update(dt);if(p.fd>.01){a.model.rotation.x-=p.fd;a.obj.updateMatrixWorld(true)}
   // the man in the recording was running flat out and lay back against it; ours goes up from where he is, so his trunk stays over his feet
   {let w=0;if(p.st==='layup'||p.up_>.01){a.bones.Hips.getWorldPosition(_l);a.bones.Neck.getWorldPosition(_r).sub(_l);const s_=Math.sin(p.yaw),c_=Math.cos(p.yaw),bk=-Math.atan2(_r.x*s_+_r.z*c_,Math.max(.1,_r.y));if(p.st==='layup')w=clamp(bk-.06,0,.55)}p.up_=lerp(p.up_||0,w,1-Math.exp(-dt*24));if(p.up_>.01){a.model.rotation.x+=p.up_;a.obj.updateMatrixWorld(true)}}};
 // the ball handler: a recorded dribble for the way he is moving, and a recorded move for each thing he can do with it
 const MV_={cross:['cross',1.7,.22,.27,.50,.46],tween:['tween',1.7,.14,.23,.52,.02],back:['back',1.7,.26,.34,.62,-.30],spin:['spin',1.9,.12,.45,.80,.30],hesi:['cross',1.5,.12,9,9,.4]};
 /* hands and bodies that meet: the man guarding keeps a forearm on a man who backs him down and a hand on the hip of one who drives past; the
    man with the ball feels for him with his free arm */
 const touch=(p,b,o,off,dt)=>{const g=C.g(),a=p.a,q=C.of&&C.of(o),d=Math.hypot(o.x-b.x,o.z-b.z),near=q&&d<1.15&&b.air<0&&!(b.stun>.1)&&!C.shot(p)&&!p.st;p.bmp=Math.max(0,(p.bmp||0)-dt*2.6);
  if(!near||g.res){a.reach=null;return}const post=off?b.post:o.post;
  if(off){a.reach=post||p.bmp>.2?{[g.hand>0?'L':'R']:{on:q.a,x:0,y:.02,hip:true,pole:[.9,-.5,-.2]}}:null}
  else a.reach=post?{L:{on:q.a,x:.10,y:.10,back:true,pole:[.8,-.7,0]},R:{on:q.a,x:-.12,y:-.02,hip:true,back:true,pole:[.8,-.7,0]}}:p.bmp>.15||d<.9?{[b.vx*Math.cos(p.yaw)-b.vz*Math.sin(p.yaw)>0?'L':'R']:{on:q.a,x:0,y:.04,hip:true,pole:[.8,-.7,-.1]}}:null};
 const handle=(p,b,o,sp,fw,lt,dt,t)=>{const g=C.g(),a=p.a,R_=g.hand>0,m=R_?'':'_m',mine=g.turn===0;a.rate=14;p.fk=Math.max(0,(p.fk||0)-dt);
  const kd=b.busy>0?b.kind:'';if(kd&&kd!==p.kd){// a new move: which clip, which way round, and when the ball leaves one hand and reaches the other
   if(kd==='cross'||kd==='spin'){const st=kd==='spin'?'spin':b.st||'cross',Q=MV_[st],mir=st==='cross'?!R_:R_;a.move(Q[0]+(mir?'_m':''),{at:-ALLKEY(Q[0])+Q[2]*.6,rate:Q[1],root:0,fade:.10});p.sm=p.bf?.14:0;p.bf=null;p.x_={t:0,a:!R_,rel:Q[2]*.35/Q[1]+.02,got:(Q[4]-Q[2]*.6)/Q[1],z:Q[5]};p.mvT=(st==='spin'?.62:.42)}
   else if(kd==='euro'){// both hands on it, swung across to the other hip over a long step
    a.gait(b.dir>0?'slide':'slide_m',4.6,{max:2.2,fade:.10});p.eu=0;p.mvT=.62}
   else if(kd==='hesi'){a.move('cross'+(R_?'_m':''),{at:-ALLKEY('cross'),rate:1.4,root:0,fade:.10,end:-.10});p.mvT=.22}
   else if(kd==='fake'){a.move('fake',{at:-.42,rate:2.3,root:0,fade:.08,end:.12});p.mvT=.34}
   else if(kd==='back'){p.mvT=.30;a.move('start'+m,{at:.1,rate:-1.3,root:0,fade:.10})}}
  p.kd=kd;p.mvT=Math.max(0,(p.mvT||0)-dt);
  const lo=g.ai.load>0&&!mine&&!g.ai.feint,shk=g.ai.load>0&&!mine&&g.ai.feint?Math.sin(t*26)*.16:0;
  if(g.eu&&off_(p)){p.eu=(p.eu||0)+dt;p.two=.10;const u=clamp(p.eu/.20,0,1),w=clamp((p.eu-.20)/.22,0,1),s=g.eu.s,x=lerp(-.26*s*u,.24*s,w)*-1,hy=lerp(1.02,1.34,Math.sin(Math.PI*clamp(p.eu/.42,0,1)));
   if(a.mv){a.mv.skip=UPB;if(p.eu>.24&&a.mv.name.startsWith('slide'))a.gait(s>0?'slide_m':'slide',3.6,{max:2,fade:.14})}if(p.eu>.52&&sp<.6&&a.mv&&!a.mv.out)a.moveOut(.18);a.rate=20;
   setPose(a,{Spine:[clamp(-s*.34*(u-w*1.6),-.34,.34),1,.36],hR:[x-.12,hy,.36],hL:[x+.12,hy,.36],eR:[-1,-.4,-.2],eL:[1,-.4,-.2],gR:.25,gL:.25},1);return}
  if(p.mvT>0&&a.mv&&!a.mv.out){setPose(a,{},0)}
  else{const side=Math.abs(lt)>Math.abs(fw)*1.3&&sp>.5&&sp<2.4;const near=Math.hypot(o.x-b.x,o.z-b.z)<2.1;a.gait(sp<.45||lo||shk?(near?'driblow':'dribstand')+m:steady(p,'o'+m,fw<-.5&&!side?'dribback':side&&(lt>0)===R_?'dribside':sp>2.5?'dribrun':'dribwalk',dt,.24)+m,sp,{max:1.6});
   // the dip before he crosses over (steal it now), and the shoulder shake that is only a fake
   // backing him down: low and wide, leaning on him; and leaning into a man he has run into
   const hit=p.bmp>.1?p.bmp:0,ln=b.post?-.30+.05*Math.sin(t*7):0;setPose(a,b.post?{Spine:[(g.hand>0?.12:-.12),1,ln]}:lo?{Spine:[0,1,.72]}:shk?{Spine:[shk,1,.40]}:hit?{Spine:[clamp((p.hx||0)*.5*hit,-.4,.4),1,.30+.2*hit]}:{},lo||shk||b.post||hit?1:0);if(a.mv)a.mv.skip=lo||shk||b.post||hit?LOW:null}};
 const off_=p=>{const g=C.g();return g.A&&p.i===g.A.i||g.A&&p.i==null};
 const LOW=new Set(['Spine']),UPB=new Set(['Spine','Spine1','Spine2','LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand']),ALLKEY=n=>({cross:.35,tween:.35,back:.425,spin:.575})[n];
 // going to the rim: the recorded layup for the legs and the leap, with the finish worked out by his hands: a finger roll, a reverse, a
 // floater, or one of five dunks. b is where the rules have him, s the shot
 const finishAt=(p,b,s,dt)=>{const a=p.a,dk=p.st==='dunk',st=p.fs,u=s?s.t:9,rel=dk?.42:s?s.need:.52,M=a.mv,ph=u<rel?u/rel:1+(u-rel);
  const over=()=>{p.yaw+=p.tw||0;p.tw=0;p.st='';return 0};/* (he keeps facing the way he came down) */if(!M||M.name!==p.lm)return over();if(ph>=1)p.ft=(p.ft||0)+dt*(p.hang>0?.25:1.05);
  // the recording: from the gather to the top of his jump, then down
  M.t=Math.max(0,M.m.key/M.m.fps+(ph<1?lerp(-.62,-.02,ph):Math.min(1.05,p.ft)));/* (the man who was filmed ran on after he landed; ours comes down on his own two feet under the rim) */
  const L=clamp((a.mvPos?a.mvPos.y:1)-1.0,0,1),up=clamp((ph-.35)/.65,0,1),e=up*up*(3-2*up),dn=clamp((ph-1)/.22,0,1),bo=dk?.20*L/.7:0,base=L;if(ph>=1&&!(p.hang>0)&&(p.ft>.34||p.ft>.15&&L<.12)){a.moveOut(.24);return over()}p.tw=0;let hR,hL,sp_=[0,1,.10],eR=[-.8,-.3,.1],eL=[.9,-.5,.1];const R=(x,y,z)=>[x,y+base,z];
  if(!dk){if(st==='reverse'){p.tw=e*1.7*(p.x>0?-1:1);hR=ph<1?R(lerp(-.1,-.26,e),lerp(1.05,2.2,e),lerp(.34,.10,e)):R(-.28,2.15,.05);hL=R(.34,1.3,.3)}
   else if(st==='floater'){hR=ph<1?R(-.14,lerp(1.1,2.12,e),lerp(.34,.30,e)):R(-.12,2.15,.42);hL=ph<.7?R(.10,lerp(1.1,1.7,e),.32):R(.4,1.4,.2)}
   else{hR=ph<1?R(-.12,lerp(1.05,2.26,e),lerp(.36,.40,e)):R(-.12,2.2,.48);hL=ph<.55?R(.12,lerp(1.05,1.6,e),.36):R(.44,1.5,.24)}}
  else{const c=clamp((ph-.30)/.50,0,1),f=clamp((ph-.80)/.20,0,1),ce=c*c*(3-2*c),fe=f*f;p.hang=Math.max(0,(p.hang||0)-(ph>=1?dt:0));
   if(st==='one'||st==='tomahawk'){const B_=st==='tomahawk'?-.34:-.08;hR=ph<1?R(lerp(-.16,-.24,ce),lerp(1.05,2.18,ce)-(st==='tomahawk'?.30*ce*(1-fe):0)+.14*fe,lerp(lerp(.32,B_,ce),.46,fe)):R(-.18,2.32-dn*.55,.50);hL=R(.46,1.45,.18);sp_=[0,1,lerp(-.12*ce,.28,fe)]}
   else if(st==='windmill'){const an=lerp(1.0,-3.75,clamp((ph-.10)/.80,0,1)),r=.58,sw=clamp((ph-.12)/.14,0,1);hR=ph<1?R(lerp(-.20,-.50,sw)+.28*fe,1.50-Math.cos(an)*r+.24*fe,.02+Math.sin(an)*r):R(-.18,2.3-dn*.5,.50);hL=R(.50,1.4,.05);sp_=[0,1,lerp(-.1*ce,.25,fe)]}
   else{const rev=st==='reverse';if(rev)p.tw=e*2.75*(p.x>0?-1:1);const z=rev?lerp(.25,-.30,fe):lerp(lerp(.30,-.05,ce),.46,fe),yy=lerp(1.05,2.15,ce)+.17*fe;hR=ph<1?R(-.15,yy,z):R(-.17,2.32-(p.hang>0?0:dn*.5),rev?-.28:.48);hL=ph<1?R(.15,yy,z):R(.17,2.32-(p.hang>0?0:dn*.5),rev?-.28:.48);sp_=[0,1,rev?lerp(0,-.18,fe):lerp(-.10*ce,.26,fe)]}}
  // at the rim his hands are on the iron, wherever that is from where he hangs
  if(dk){const w=clamp((ph-.93)/.07,0,1)*clamp(1-(p.ft-(p.hang>0?9:.10))/.12,0,1);if(w>0){const r=Math.hypot(b.x,b.z)||1,K=a.obj.scale.y,yw=p.yaw+p.tw,fx=Math.sin(yw),fz=Math.cos(yw),on=(sd,h)=>{const wx=b.x/r*.21+b.z/r*.12*sd-b.x,wz=b.z/r*.21-b.x/r*.12*sd-b.z,q=[(wx*fz-wz*fx)/K,(RIM+.02-bo)/K,(wx*fx+wz*fz)/K];return h.map((v,i)=>lerp(v,q[i],w))};const sg=(b.z*fz+b.x*fx)<0?1:-1;hR=on(sg,hR);if(st==='two'||st==='reverse')hL=on(-sg,hL)}}
  a.rate=30;setPose(a,{Spine:sp_,hR,hL,eR,eL,gR:p.hang>0&&ph>=1?.7:.35,gL:.3},1);return bo};
 // ---------------------------------------------------------------- the ball: dribbled, carried up, in flight
 const loc=(p,b,v)=>{const fx=Math.sin(p.yaw),fz=Math.cos(p.yaw),x=v.x-b.x,z=v.z-b.z;return [x*fz-z*fx,v.y,x*fx+z*fz]},glo=(p,b,q,v)=>{const fx=Math.sin(p.yaw),fz=Math.cos(p.yaw);return v.set(b.x+q[0]*fz+q[2]*fx,q[1],b.z-q[0]*fx+q[2]*fz)};
 const under=(p,b,R_,v)=>{palm(p.a,R_,v);const q=loc(p,b,v);q[1]-=.115;q[2]+=.03;return q};
 const bounce=y=>{SND.tone(92,.05,.10,'sine',60)};
 const carry=(p,b,dt,t)=>{const g=C.g(),a=p.a,s=C.shot(p),fx=Math.sin(p.yaw),fz=Math.cos(p.yaw),hs=g.hand>0;
  if(s&&!s.done||p.st||b.kind==='fake'&&p.mvT>0||p.two>0){p.two=Math.max(0,(p.two||0)-dt);p.x_=null;p.bf=null;palm(a,true,_r);palm(a,false,_l);const one=(p.st==='layup'||p.st==='dunk')&&(_r.distanceTo(_l)>.40||s&&s.t>.24&&!['two','reverse'].includes(p.st==='dunk'?p.fs:''));_w.copy(one?_r:_l.lerp(_r,.6));_w.y+=p.st==='dunk'?.05:.10;_w.x+=fx*.05;_w.z+=fz*.05;p.gt=(p.gt||0)+dt;ball.position.lerp(_w,1-Math.exp(-dt*(p.st?lerp(13,36,clamp(p.gt/.16,0,1)):34)));if(!(p.st==='dunk'))clearOf([a,...C.legs(p)],ball.position,.12);return}
  let q;const X=p.x_;
  if(X){X.t+=dt;const u=clamp((X.t-X.rel)/(X.got-X.rel),0,1);if(X.t<=X.rel||!X.f)X.f=under(p,b,X.a,_w);const to=under(p,b,!X.a,_r);if(X.t<=X.rel)q=X.f;else{if(!X.b&&u>.5){X.b=1;bounce()}q=[lerp(X.f[0],to[0],u),hop(u,X.f[1],to[1]),lerp(X.f[2],to[2],u)+(X.z-(X.f[2]+to[2])/2)*4*u*(1-u)]}if(u>=1){p.x_=null;p.bf=null;p.held=.05}}
  else{const V=a.mv,h=under(p,b,hs,_w);p.held=Math.max(0,(p.held||0)-dt);
   // the ball keeps its own time: once it is on its way to the floor it goes down and comes up, whatever step he changes to meanwhile
   const L_=V&&V.loop&&V.m.rel!=null,T=L_?(V.m.n-1)/V.m.fps:1,rt=L_?Math.max(.3,V.rate):1,ph=L_?(V.t/T-V.m.rel/(V.m.n-1)+1)%1:0,air=clamp(.40*rt/T,.42,.66);
   if(p.bf){const B=p.bf,u=Math.min(1,(B.t+=dt)/B.T);if(u>.5&&!B.b){B.b=1;bounce()}q=[lerp(B.f[0],h[0],u),hop(u,B.f[1],h[1]),lerp(B.f[2],h[2],u)+.12*4*u*(1-u)];if(u>=1){p.bf=null;p.hs=0}}
   else{q=h;p.hs=(p.hs||0)+dt;if(L_&&!p.held&&(p.pf!=null&&ph<p.pf-.4||p.hs>(1-air)*T/rt*1.5+.06))p.bf={f:h.slice(),t:0,T:air*T/rt}}
   p.pf=L_?ph:null}
  glo(p,b,q,_w);const near=ball.position.distanceToSquared(_w)<.6;p.sm=Math.max(0,(p.sm||0)-dt);if(near)ball.position.lerp(_w,1-Math.exp(-dt*(p.sm>0?15:46)));else ball.position.lerp(_w,1-Math.exp(-dt*20));for(const f of C.legs(p))offLegs(f,ball.position,.12);offLegs(a,ball.position,.12);ball.rotation.x-=dt*6};
 return {man,carry,up,leap,HOOP,JS,bone,palm,glo,loc}}
