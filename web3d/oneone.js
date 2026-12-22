// One on one, the 3D side: the rules and the computer's brain are in street.js. The camera sits behind the man with the ball. You
// steer with the stick, MOVE is a crossover, a step back or a pump fake (whichever way you hold the stick), SHOOT is the shot meter:
// the green is wide when you are open and shrinks as a hand comes up. On defence the same two buttons jump and reach for the steal.
import {THREE,player,setPose,SND,clamp,lerp,rand} from './core.js';
import * as R from './street.js';
const G9=9.81,RIM=3.048,V=(x,y,z)=>new THREE.Vector3(x,y,z),UP=V(0,1,0);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export async function play({S,scene,camera,GM,me,ball,fans,goal,hud,step,physics}){
 const BODY=[{tall:1.03,weight:.35,muscle:.4},{tall:1.05,weight:0,muscle:.4},{tall:1.04,muscle:.7},{tall:1.09,muscle:.8},{tall:1.13,muscle:1.1,neck:.8,limb:.35}];   // Ty is soft in the middle, the Champ is 6'8" and built
 const foe=await player('basketball','#b91c1c','#f8fafc',R.OPP[0].num,'',undefined,BODY[0]);scene.add(foe.obj);
 const P=[{a:me,s:0,yaw:Math.PI},{a:foe,s:1,yaw:0}];for(const p of P){p.a.obj.position.y=0;p.a.play('idle');p.ph=0;p.sh=0}
 let k=0,g=null,phase='idle',wait=0,fly=null,ph=0,side=1,sideT=1,axis={x:0,y:0},meterOn=false,zt=0,camP=V(0,3.1,14),camL=V(0,1.5,2),said={},grab=null,held=null;
 const chg=S.charge({fill:.62,label:'RELEASE'}),D=GM.D,help=D<.15,_a=V(0,0,0),_b=V(0,0,0);S.arc(chg,()=>[_a.copy(me.obj.position),_b.copy(me.obj.position).setY(me.obj.position.y+1.98)]);
 S.tag(()=>g&&phase!=='done'?_a.copy(me.obj.position).setY(0):null,{n:'30 CARTER',c:'#38bdf8'});S.tag(()=>g&&phase!=='done'?_b.copy(foe.obj.position).setY(0):null,{n:()=>`${R.OPP[k].num} ${R.OPP[k].n.replace(/^The /,'').toUpperCase()}`,c:'#f87171',ring:false});
 const label=()=>{const o=R.OPP[k];hud(`${o.n} · ${g.s[0]}-${g.s[1]}`);S.board({style:'nba',t:[{n:'You',v:g.s[0],c:'#1d4ed8'},{n:o.n.replace(/^The /,''),v:g.s[1],c:'#b91c1c'}],c:[[g.turn===0?'Your ball':'Defend','hi'],[String(Math.max(0,Math.ceil(g.clock))),g.clock<4?'hot clk':'clk']]});goal(k)};
 const pads=()=>{const o=g.turn===0,sh=!!g.shot;S.pad('act',{label:o?'SHOOT':'JUMP',off:!!g.res});S.pad('act2',{label:o?(axis.y<-.5&&Math.abs(axis.x)<.6?'STEP BACK':Math.abs(axis.x)+Math.abs(axis.y)<.3?'FAKE':'CROSS'):'STEAL',off:!!g.res||sh&&!o})};
 const start=()=>{const o=R.OPP[k];g=R.match({opp:o,D,rnd:GM.rnd,up:GM.up,to:7});S.call(o.n.toUpperCase(),'gold',`${o.d} First to 7`);poss(true)};
 const poss=first=>{phase='live';fly=null;grab=null;held=null;meterOn=false;chg.hide();side=1;sideT=1;for(const p of P){const b=p.s===g.turn?g.A:g.B;p.a.moveOut(.15);p.a.mv=null;p.a._from=null;p.a.obj.position.set(b.x,0,b.z);p.yaw=p.s===g.turn?Math.PI:0;p.air=0;p.st='';p.a.rate=12;p.a.play('idle',.15)}
  if(!first)S.call(g.turn===0?'YOUR BALL':'GET A STOP',g.turn===0?'gold':'','');
  const T=g.turn===0?(said.o?'':S.touch?'Drag to dribble. MOVE beats him, SHOOT when the green is wide':'Arrows to dribble · Shift for a move · hold Space to shoot'):(said.d?'':S.touch?'Stay between him and the rim. JUMP when he shoots, STEAL when the ball dips':'Stay in front · Space to jump when he shoots · Shift to steal when the ball dips');said[g.turn===0?'o':'d']=1;S.tip(T);if(T)setTimeout(()=>S.alive&&S.tip(''),5200);label();pads()};
 // ---------------------------------------------------------------- your hands on it
 const zones=()=>{const q=g.shot;if(!q||q.done)return;const w=R.green(g,q.kind==='jumper'?q.d:1,R.cover(g.A,g.B,g.B.air>.05&&g.B.air<.62),q.kind)*(help?1.35:1);chg.zones([[.9-w,.9+w,'green'],[.9-w-.06,.9-w,'amber'],[.9+w,.9+w+.06,'amber'],[1.06,1.15,'red']])};
 const letGo=()=>{if(!meterOn)return;meterOn=false;const v=chg.stop();if(!g.shot||g.shot.done)return;const x=.9+(v-.9)/(help?1.35:1),q=R.release(g,x);if(!q)return;if(g.shot.kind!=='dunk')S.read([['Timing',q.tier==='perfect'?'Excellent':q.tier==='good'?(q.e<0?'Slightly early':'Slightly late'):q.e<0?'Early':'Late',q.tier==='perfect'||q.tier==='good'?'good':'bad'],['Coverage',`${q.c>.6?'Smothered':q.c>.3?'Contested':q.c>.1?'Open':'Wide open'} ${Math.round(q.c*100)}%`,q.c>.6?'bad':q.c>.3?'ok':'good'],['Distance',`${Math.round((g.shot.d||0)*3.281)} ft`]],{title:'Shot',bar:q.e/.2});S.grade(g.shot.block?'BLOCKED':q.tier==='perfect'?(g.shot.kind==='dunk'?'SLAM':'EXCELLENT RELEASE'):q.tier==='good'?(q.e<0?'SLIGHTLY EARLY':'SLIGHTLY LATE'):q.e<0?'EARLY':'LATE',q.tier,q.c>.6?'Smothered':q.c>.3?'Contested':'Wide open')};
 S.act={down(){if(!g||g.res||phase!=='live')return;if(g.turn===0){if(R.shoot(g,g.A,g.B)){up(P[0]);if(g.shot.kind!=='dunk'){meterOn=true;chg.start();zones()}}}else if(R.jump(g.B))SND.tone(180,.05,.05)},up(){if(meterOn)letGo()}};
 S.act2={down(){if(!g||g.res||phase!=='live')return;if(g.turn===1){R.reach(g);return}const x=axis.x,y=axis.y;if(y<-.5&&Math.abs(x)<.6)R.stepBack(g,g.A);else if(Math.abs(x)+Math.abs(y)<.3){if(R.fake(g,g.A,g.B)){P[0].fk=.36}}else R.crossOver(g,g.A,g.B,Math.abs(x)>.3?Math.sign(x):-g.hand,0)}};
 S.pads([{a:'act',label:'SHOOT'},{a:'act2',label:'CROSS'}]);S.stick(true);
 S.onDown=()=>{if(!S.touch)S.act.down()};S.onUp=()=>{if(!S.touch)S.act.up()};S.onMove=()=>{};
 // ---------------------------------------------------------------- the ball in the air
 const up=p=>{const s=g.shot;p.st=s.kind;p.t0=S.t;if(s.kind==='jumper'){p.a.play('idle',.1);p.a.move('jumper',{at:-.66,rate:0,hold:true,root:.2,fade:.1})}else SND.tone(200,.05,.05)};
 const arc=(from,tx,tz,th)=>{const dx=tx-from.x,dz=tz-from.z,r=Math.hypot(dx,dz)||.01,H=RIM-from.y;let t=th;while(r*Math.tan(t)-H<r*.12&&t<1.5)t+=.03;const v=Math.sqrt(G9*r*r/(2*Math.cos(t)**2*Math.max(.01,r*Math.tan(t)-H)));return V(dx/r*Math.cos(t)*v,Math.sin(t)*v,dz/r*Math.cos(t)*v)};
 const launch=()=>{const s=g.shot,p=P[g.turn],from=ball.position.clone();if(s.block){const d=P[1-g.turn];fly={p:from,v:V((g.B.x-g.A.x)*-.6+rand(-1,1),1.2,Math.abs(g.A.z-g.B.z)*2+5.5),t:0,maxY:from.y,block:true};SND.thud();S.shake(.05);S.haptic(60);fans.cheer(.8);return}
  if(s.kind==='dunk'){fly={dunk:true,t:0,from};return}
  let tx=0,tz=0;if(!s.made){const m=clamp(Math.abs(s.e)-s.w,.005,.12),r=Math.hypot(from.x,from.z)||1,short=s.e<0||Math.abs(s.e)<.002?1:-1,o=.40+m*2.4;tx=from.x/r*o*short*.8+from.z/r*.16*side;tz=from.z/r*o*short*.8-from.x/r*.16*side}
  const v=arc(from,tx,tz,s.kind==='layup'?1.13:s.d>6?.86:.93);fly={p:from,v,t:0,touched:null,made:false,maxY:from.y,prevY:from.y,miss:!s.made};SND.tone(300,.06,.06)};
 const over=()=>{const w=g.res,mine=g.turn===0,s=g.shot||{c:0,e:0},two=s.two;phase='rest';wait=S.t+(g.over?1.9:1.25);chg.hide();meterOn=false;
  const T={made:mine?[two?'FROM DOWNTOWN':s.kind==='dunk'?'SLAM DUNK':s.kind==='layup'?'TO THE RACK':'BUCKET','good',`+${two?2:1}`]:[two?'HE HITS A TWO':'HE SCORES','bad','']
   ,miss:mine?['NO GOOD','bad',s&&s.c>.55?'He had a hand in your face: make a move first':s&&s.e<0?'Let go a touch later':'Let go a touch sooner']:['STOP!','good',s&&s.c>.55?'Great contest':'He missed it'],block:mine?['BLOCKED','bad','Beat him first, or step back']:['GET THAT OUT','good','Blocked'],
   steal:['STOLEN!','good','You read it'],strip:['PICKED OFF','bad','He knew that move was coming: mix in a fake or a step back'],poke:['POKED AWAY','bad','Keep the ball moving in front of him'],clock:mine?['SHOT CLOCK','bad','']:['SHOT CLOCK','good','Twelve seconds of defense']}[w];
  S.call(...T);const good=mine===(w==='made')&&(mine||w!=='made');if(good){SND.cheer(w==='made'?.8:.6);fans.cheer(.7)}else SND.groan();S.haptic(good?[25,30,40]:50);if(mine&&w==='made'&&(two||s.kind==='dunk'))S.slowmo(.5,.5);
  if(['steal','strip','poke'].includes(w))grab={t:0,who:mine?1:0,from:ball.position.clone()};P.forEach(p=>{if(p.s===(good?0:1)&&w==='made')p.cel=1});label()};
 const nextUp=()=>{P.forEach(p=>p.cel=0);if(!g.over){R.next(g);poss();return}
  if(g.s[0]>g.s[1]){k++;SND.cheer(1.3);S.confetti(V(0,3,2),140);if(k>=R.OPP.length){finish();return}foe_(k).then(()=>{if(S.alive)start()});phase='idle';S.call('YOU WIN','good',`${g.s[0]}-${g.s[1]}. ${R.OPP[k].n} is next`);return}finish()};
 const foe_=async n=>{const f=await player('basketball',['#b91c1c','#7c3aed','#0f766e','#c2410c','#111827'][n],['#f8fafc','#fde047','#f8fafc','#fef3c7','#facc15'][n],R.OPP[n].num,'',undefined,BODY[n]);await new Promise(r=>setTimeout(r,1500));scene.remove(P[1].a.obj);P[1].a=f;scene.add(f.obj);f.play('idle');P[1].st=''};
 const finish=()=>{if(phase==='done')return;phase='done';S.stick(false);setTimeout(()=>GM.finish(k,k>=R.OPP.length?'You beat all five. The court is yours.':`${k?`You beat ${R.OPP.slice(0,k).map(o=>o.n).join(', ')}. `:''}${R.OPP[k].n} took you ${g.s[1]}-${g.s[0]}.`),900)};
 // ---------------------------------------------------------------- bodies: legs from the recorded run, the rest posed by what he is doing
 const HOOP=V(0,RIM,0);P.forEach(p=>p.lk=V(0,1,0));const _w=V(0,0,0),_l=V(0,0,0),_r=V(0,0,0);
 const man=(p,b,o,off,dt,t)=>{const a=p.a,sp=Math.hypot(b.vx,b.vz),s=g.shot,shooting=off&&s&&!g.res||off&&p.st;let want=off?(sp>1.1?Math.atan2(b.vx,b.vz):Math.atan2(-b.x,-b.z)):Math.atan2(o.x-b.x,o.z-b.z);
  // he keeps his chest toward the rim as he slides sideways, and never turns his back
  if(off){const rim=Math.atan2(-b.x,-b.z);want=rim+clamp(wrap(want-rim),-1.15,1.15);if(shooting)want=rim}
  p.yaw+=clamp(wrap(want-p.yaw),-dt*(off?8:10),dt*(off?8:10));a.obj.rotation.set(0,p.yaw,0);const fx=Math.sin(p.yaw),fz=Math.cos(p.yaw),fw=b.vx*fx+b.vz*fz,lt=b.vx*fz-b.vz*fx;   // speed ahead and to his left
  let y=0;p.x=b.x;p.z=b.z;
  if(off&&p.st==='jumper'){const M=a.mv;if(M&&s){const u=clamp(s.t/s.need,0,1);if(!s.done)M.t=M.m.key/M.m.fps+lerp(-.66,-.10,u<1?u*u*(3-2*u):1);else if(M.hold){M.hold=false;M.rate=1;M.end=M.m.key/M.m.fps+.62;M.fade=.22}setPose(a,{},0)}else if(!M)p.st=''}
  else if(off&&(p.st==='layup'||p.st==='dunk')){const u=s?s.t:9,J=clamp((u-.16)/.72,0,1);y=(p.st==='dunk'?.84:.60)*4*J*(1-J);if(u>.95){p.st='';}a.play('run',.1);a.mixer.timeScale=.35;const hi=p.st==='dunk'?2.42:2.28;
   setPose(a,s&&!s.done||u<.62?{Spine:[0,1,.06],hR:[-.12,lerp(1.1,hi,clamp(u/.42,0,1)),.34],hL:u<.3?[.12,1.15,.36]:[.42,1.5,.28],eR:[-.7,-.4,.2],eL:[1,-.5,0],gR:.25,RightUpLeg:[-.08,-.35,1],RightLeg:[0,-1,-.35],LeftUpLeg:[.08,-1,-.12],LeftLeg:[0,-1,-.4]}:{Spine:[0,1,.1],hR:p.st==='dunk'?[-.16,2.1,.5]:[-.16,1.9,.45],hL:[.42,1.2,.28],eR:[-.7,-.4,.2],eL:[1,-.5,0]},1)}
  else if(!off&&b.air>=0){const J=clamp(b.air/.70,0,1);y=.52*4*J*(1-J);a.play('idle',.08);setPose(a,{Spine:[0,1,.08],hR:[-.12,2.3,.34],hL:[.34,1.75,.36],eR:[-1,.1,.2],eL:[1,.1,.2],upR:[0,.1,-1],upL:[0,.1,-1],gR:0,gL:0,RightUpLeg:[-.10,-1,.10],RightLeg:[0,-1,-.45],LeftUpLeg:[.10,-1,.02],LeftLeg:[0,-1,-.35]},1);a.rate=18}
  else{a.rate=14;const run=off?sp>1.1:fw>2.6&&Math.abs(lt)<fw;p.ph+=dt*(3+sp*2.1);const q=Math.sin(p.ph*1.6),c=Math.cos(p.ph*1.6),L={};
   if(run)a.stride(sp,fw<-.4);
   else{a.play('idle',.16);a.mixer.timeScale=1;// a low stance, feet sliding: the lead foot reaches, the other catches up
    const m=clamp(sp/3,0,1),dirx=clamp(lt/3,-1,1),dz=clamp(fw/3,-1,1),w=off?.16:.33,bend=off?.42:.58;Object.assign(L,{RightUpLeg:[-w+(dirx*.30*q)*m,-1+Math.max(0,c)*.16*m,bend+dz*.35*q*m],RightLeg:[-.04,-1,-bend*.92+Math.max(0,c)*-.25*m],LeftUpLeg:[w-(-dirx*.30*q)*m*-1*1,-1+Math.max(0,-c)*.16*m,bend-dz*.35*q*m],LeftLeg:[.04,-1,-bend*.92+Math.max(0,-c)*-.25*m]})}
   if(p.cel&&!off||p.cel)setPose(a,'celebrate',1);
   else if(off&&!g.res){// the hand rides the ball; the other arm keeps the defender off
    const by=ball.position.y,hy=clamp(by+.10,.62,1.12),lo=g.ai.load>0&&g.turn===1&&!g.ai.feint,shk=g.ai.load>0&&g.turn===1&&g.ai.feint?Math.sin(t*26)*.16:0,ln=lo?.62:b.kind==='cross'?.55:b.kind==='back'?-.02:.34,fk=p.fk>0?1:0,R_=side>0;p.fk=Math.max(0,(p.fk||0)-dt);
    if(fk)setPose(a,{...L,Spine:[0,1,.06],hR:[-.10,1.72,.32],hL:[.12,1.68,.30],eR:[-.4,-.8,.4],eL:[.8,-.6,.2]},1);
    else setPose(a,{...L,Spine:[clamp(-lt*.05,-.25,.25)+shk,1,ln],[R_?'hR':'hL']:[(R_?-1:1)*.34,hy,.40],[R_?'hL':'hR']:[(R_?1:-1)*.40,1.08,.34],eR:[-1,-.6,-.35],eL:[1,-.6,-.35],[R_?'upR':'upL']:[0,1,.1],gR:.12,gL:.12},1)}
   else if(!off&&!g.res){const h=b.stun>0?1:0;setPose(a,h?{...L,Spine:[clamp(b.vx*.12,-.4,.4),1,.55],hR:[-.6,.95,.2],hL:[.6,1.05,.1],eR:[-1,-.4,-.4],eL:[1,-.4,-.4]}:{...L,Spine:[0,1,.40],Head:[0,1,.05],hR:[-.70,1.42,.30],hL:[.64,1.16,.46],eR:[-1,-.5,-.3],eL:[1,-.5,-.3],upR:[-.2,.3,-1],upL:[.2,.2,-1],gR:.08,gL:.08},1)}
   else setPose(a,{...L,Spine:[0,1,.12]},.8)}
  a.obj.position.set(b.x,y,b.z);p.y=y;a.balance=y<.02;a.look=off?(s||g.res?HOOP:p.lk.set(o.x,1.5,o.z)):fly?ball.position:p.lk.set(o.x,1.25,o.z);a.update(dt)};
 // ---------------------------------------------------------------- the ball: dribbled, carried up, in flight
 const carry=(p,b,dt,t)=>{const a=p.a,s=g.shot,fx=Math.sin(p.yaw),fz=Math.cos(p.yaw);
  if(s&&!s.done||p.fk>0){a.bones.RightHandMiddle1.getWorldPosition(_r);a.bones.LeftHandMiddle1.getWorldPosition(_l);const two=s&&s.kind!=='jumper'&&s.t>.3;_w.copy(two?_r:_l.lerp(_r,.6));_w.y+=.10;_w.x+=fx*.05;_w.z+=fz*.05;ball.position.lerp(_w,1-Math.exp(-dt*30));return}
  sideT=g.hand;const hs=g.hand>0?1:-1;side=hs;if(b.kind==='cross')ph+=dt/.40;else ph+=dt/(Math.hypot(b.vx,b.vz)>1.5?.50:.60);p.sx=lerp(p.sx??hs,hs,1-Math.exp(-dt*13));const f=ph%1,u=Math.abs(2*f-1),lo=g.ai.load>0&&g.turn===1&&!g.ai.feint,top=lo||b.kind==='cross'?.60:.98;p.top=lerp(p.top??top,top,1-Math.exp(-dt*12));if(f<(p.pf??0))0;if((p.pf??0)<.5&&f>=.5)SND.tone(92,.05,.10,'sine',60);p.pf=f;
  const lx=-p.sx*.36,lz=.40;_w.set(b.x+fz*lx+fx*lz,.12+(p.top-.12)*(2*u-u*u),b.z-fx*lx+fz*lz);ball.position.lerp(_w,1-Math.exp(-dt*34));ball.rotation.x-=dt*6};
 S.focus=()=>camP.length()+1.6;
 const frame=(dt,t)=>{if(!g)return;const ax=S.axis();axis={x:clamp(ax.x,-1,1),y:clamp(ax.y,-1,1)};
  if(window.__bfs3dAuto&&phase==='live')bot(dt);
  if(phase==='live'){for(let q=0,n=Math.max(1,Math.ceil(dt/.012));q<n&&!g.res;q++)R.step(g,dt/n,axis);
   if(g.ev.length){for(const e of g.ev){if(e==='ankles'){S.pop('ANKLES!',V(g.B.x,2.1,g.B.z),'gold');fans.cheer(.6);SND.cheer(.4)}else if(e==='sitting')S.pop('HE IS SITTING ON IT',V(g.B.x,2.2,g.B.z),'bad');else if(e==='cross')SND.tone(140,.05,.05);else if(e==='up'&&g.turn===1)up(P[1]);else if(e==='let')launch()}g.ev.length=0}
   if(meterOn){zt-=dt;if(zt<=0){zt=.07;zones()}if(chg.value>=1.14)letGo()}
   if(g.shot&&!g.shot.done&&g.turn===0&&g.shot.kind==='dunk'&&g.shot.t>=.42){R.release(g,.9);S.grade('SLAM','perfect','')}
   if(g.res&&phase==='live')over();label();pads()}
  man(P[g.turn],g.A,g.B,true,dt,t);man(P[1-g.turn],g.B,g.A,false,dt,t);
  if(fly){fly.t+=dt;if(fly.dunk){const u=clamp(fly.t/.16,0,1);ball.position.lerpVectors(fly.from,V(0,RIM+.10,0),u);if(u>=1&&!fly.in){fly.in=1;physics.swish();SND.rim();SND.thud();S.shake(.06);fly={p:V(0,RIM-.05,0),v:V(0,-5,0),t:.6,maxY:9,prevY:0,made:true}}}
   else{for(let q=0;q<8;q++)step(dt/8,fly);ball.position.copy(fly.p);ball.rotation.x-=dt*11;
    if(!g.res&&g.shot){const f=fly;if(f.block&&f.t>.25||f.made&&f.p.y<2.5||!f.made&&f.t>.35&&f.v.y<0&&f.p.y<2.35){g.shot.made=!f.block&&!!f.made;R.settle(g);g.ev.length=0;over()}}}}
  else if(grab){grab.t+=dt;P[grab.who].a.bones.RightHandMiddle1.getWorldPosition(_r);ball.position.lerpVectors(grab.from,_r,clamp(grab.t/.22,0,1))}
  else carry(P[g.turn],g.A,dt,t);
  if(phase==='rest'&&t>wait)nextUp();
  // the camera: over the ball handler's shoulder, always looking at the rim
  const A=g.A,ph_=camera.aspect<.9,r=Math.hypot(A.x,A.z)||1,bx=A.x/r,bz=A.z/r,back=ph_?4.6:3.3,near=clamp((4-r)/4,0,1);const tx=A.x+bx*back*.55+(ph_?0:.5),tz=Math.max(A.z+bz*back*.6+back*.55,ph_?5.2:4.4),ty=(ph_?2.9:2.25)+near*.6;
  camP.lerp(_w.set(clamp(tx,-8.6,8.6),ty,Math.min(tz,15.8)),1-Math.exp(-dt*3.2));const see=fly&&!fly.block?.35:0;camL.lerp(_l.set(lerp(A.x*.42,ball.position.x,see),lerp(ph_?1.72:1.62,ball.position.y*.6+1,see),lerp(A.z*.30-1.2,ball.position.z,see)),1-Math.exp(-dt*4));camera.position.copy(camP);camera.lookAt(camL)};
 // test hook: plays both ends well enough to finish a run
 const bot=dt=>{const A=g.A,B=g.B;if(g.turn===0){if(g.shot){if(meterOn&&chg.value>=.9)letGo();return}const c=R.cover(A,B,false),r=Math.hypot(A.x,A.z);axis={x:Math.sin(S.t*2.2)*.9,y:.7};if(S.t%1.3<dt)S.act2.down();if(r<2.6||c<.25&&r<8.5&&g.t>.6||g.clock<1.2)S.act.down()}
  else{const r=Math.hypot(A.x,A.z)||1,tx=A.x-A.x/r*1.1,tz=A.z-A.z/r*1.1;axis={x:clamp((tx-B.x)*3,-1,1),y:clamp(-(tz-B.z)*3,-1,1)};if(g.shot&&g.shot.t>.2&&B.air<0&&!g.shot.j2){g.shot.j2=1;S.act.down()}}};
 S.lens(camera.aspect<.9?56:46,0);S.maxFov=64;S.keep=null;camera.position.copy(camP);camera.lookAt(camL);start();
 return {frame,state:()=>({phase,k,s:g&&g.s,turn:g&&g.turn,res:g&&g.res,g})}}
