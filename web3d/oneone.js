// One on one, the 3D side: the rules and the computer's brain are in street.js. The camera sits behind the man with the ball. You
// steer with the stick, MOVE is a crossover, a step back or a pump fake (whichever way you hold the stick), SHOOT is the shot meter:
// the green is wide when you are open and shrinks as a hand comes up. On defence the same two buttons jump and reach for the steal.
import {clock as fixed} from './clock.js';
import {THREE,player,mine,rival,SND,clamp,lerp} from './core.js';
import * as R from './street.js';
import {rig} from './hands.js';
const G9=9.81,RIM=3.048,V=(x,y,z)=>new THREE.Vector3(x,y,z);
export async function play({S,scene,camera,GM,me,ball,fans,hud,step,physics}){S.warm=true;const me_=mine('basketball');
 const BODY=[{tall:1.03,weight:.35,muscle:.4},{tall:1.05,weight:0,muscle:.4},{tall:1.04,muscle:.7},{tall:1.09,muscle:.8},{tall:1.13,muscle:1.1,neck:.8,limb:.35}];   // Ty is soft in the middle, the Champ is 6'8" and built
 const OP=R.OPP,NM=[me_.num,me_.n];
 const foe=await player('basketball',...rival('basketball'),OP[0].num,'',undefined,BODY[0]);scene.add(foe.obj);
 const P=[{a:me,s:0,yaw:Math.PI},{a:foe,s:1,yaw:0}];for(const p of P){p.a.obj.position.y=0;p.a.play('idle');p.ph=0;p.sh=0}
 let k=0,g=null,phase='idle',wait=0,fly=null,ph=0,side=1,sideT=1,axis={x:0,y:0},meterOn=false,zt=0,camP=V(0,3.1,14),camL=V(0,1.5,2),said={},grab=null,held=null,camS=1,cutC=0;
 const chg=S.charge({fill:.62,label:'RELEASE'}),D=GM.D,help=D<.15,_a=V(0,0,0),_b=V(0,0,0);S.arc(chg,()=>[_a.copy(me.obj.position),_b.copy(me.obj.position).setY(me.obj.position.y+1.98)]);
 S.tag(()=>g&&phase!=='done'?_a.copy(me.obj.position).setY(0):null,{n:`${NM[0]} ${NM[1]}`,c:'#38bdf8'});S.tag(()=>g&&phase!=='done'?_b.copy(foe.obj.position).setY(0):null,{n:()=>`${OP[k].num} ${OP[k].n.replace(/^The /,'').toUpperCase()}`,c:'#f87171',ring:false});
 const label=()=>{const o=OP[k];hud(`${o.n} · ${g.s[0]}-${g.s[1]}`);S.board({style:'nba',t:[{n:'You',v:g.s[0],c:me_.c1},{n:o.n.replace(/^The /,''),v:g.s[1],c:'#b91c1c'}],c:[[g.turn===0?'Your ball':'Defend','hi'],[String(Math.max(0,Math.ceil(g.clock))),g.clock<4?'hot clk':'clk']]})};
 const pads=()=>{const o=g.turn===0,sh=!!g.shot;S.pad('act',{label:o?'SHOOT':'JUMP',off:!!g.res});S.pad('act2',{label:o?(axis.y<-.5&&Math.abs(axis.x)<.6?'STEP BACK':Math.abs(axis.x)+Math.abs(axis.y)<.3?'FAKE':axis.y>.6&&Math.abs(axis.x)<.55?'SPIN':Math.abs(axis.x)>.3&&Math.sign(axis.x)===g.hand?'HESI':'CROSS'):'STEAL',off:!!g.res||sh&&!o})};
 const start=()=>{const o=OP[k];g=R.match({opp:o,D,rnd:GM.rnd,up:GM.up,to:7});S.call(o.n.toUpperCase(),'gold',`${o.d} First to 7`);poss(true)};
 const poss=first=>{phase='live';fly=null;grab=null;held=null;meterOn=false;chg.hide();side=1;sideT=1;for(const p of P){const b=p.s===g.turn?g.A:g.B;p.a.moveOut(.15);p.a.mv=null;p.a._from=null;p.a.obj.position.set(b.x,0,b.z);p.yaw=p.s===g.turn?Math.PI:0;p.air=0;p.st='';p.tw=0;p.x_=null;p.kd='';p.mvT=0;p.hang=0;p.bf=null;p.a.rate=12;p.a.play('idle',.15)}S.blink();cutC=1;
  if(!first)S.call(g.turn===0?'YOUR BALL':'GET A STOP',g.turn===0?'gold':'','');
  const T=g.turn===0?(said.o?'':S.touch?'Drag to dribble. MOVE beats him, SHOOT when the green is wide':'Arrows to dribble · Shift for a move · hold Space to shoot'):(said.d?'':S.touch?'Stay between him and the rim. JUMP when he shoots, STEAL when the ball dips':'Stay in front · Space to jump when he shoots · Shift to steal when the ball dips');said[g.turn===0?'o':'d']=1;S.tip(T);if(T)setTimeout(()=>S.alive&&S.tip(''),5200);label();pads()};
 // ---------------------------------------------------------------- your hands on it
 const zones=()=>{const q=g.shot;if(!q||q.done)return;const w=R.green(g,q.kind==='jumper'?q.d:1,R.cover(g.A,g.B,g.B.air>.05&&g.B.air<.62),q.kind)*(help?1.35:1);chg.zones([[.9-w,.9+w,'green'],[.9-w-.06,.9-w,'amber'],[.9+w,.9+w+.06,'amber'],[1.06,1.15,'red']])};
 const letGo=()=>{if(!meterOn)return;meterOn=false;const v=chg.stop();if(!g.shot||g.shot.done)return;const x=.9+(v-.9)/(help?1.35:1),q=R.release(g,x);if(!q)return;if(g.shot.kind!=='dunk')S.read([['Timing',q.tier==='perfect'?'Excellent':q.tier==='good'?(q.e<0?'Slightly early':'Slightly late'):q.e<0?'Early':'Late',q.tier==='perfect'||q.tier==='good'?'good':'bad'],['Coverage',`${q.c>.6?'Smothered':q.c>.3?'Contested':q.c>.1?'Open':'Wide open'} ${Math.round(q.c*100)}%`,q.c>.6?'bad':q.c>.3?'ok':'good'],['Distance',`${Math.round((g.shot.d||0)*3.281)} ft`]],{title:'Shot',bar:q.e/.2});S.grade(g.shot.block?'BLOCKED':q.tier==='perfect'?(g.shot.kind==='dunk'?'SLAM':'EXCELLENT RELEASE'):q.tier==='good'?(q.e<0?'SLIGHTLY EARLY':'SLIGHTLY LATE'):q.e<0?'EARLY':'LATE',q.tier,q.c>.6?'Smothered':q.c>.3?'Contested':'Wide open')};
 S.act={down(){if(!g||g.res||phase!=='live')return;if(g.turn===0){if(R.shoot(g,g.A,g.B)){up(P[0]);if(g.shot.kind!=='dunk'){meterOn=true;chg.start();zones()}}}else if(R.jump(g.B))SND.tone(180,.05,.05)},up(){if(meterOn)letGo()}};
 S.act2={down(){if(!g||g.res||phase!=='live')return;if(g.turn===1){R.reach(g);return}const x=axis.x,y=axis.y;if(y<-.5&&Math.abs(x)<.6)R.stepBack(g,g.A);else if(Math.abs(x)+Math.abs(y)<.3){if(R.fake(g,g.A,g.B)){P[0].fk=.36}}else if(y>.6&&Math.abs(x)<.55)R.spin(g,g.A,g.B,-g.hand,0);else if(Math.abs(x)>.3&&Math.sign(x)===g.hand)R.hesi(g,g.A,g.B,0);else R.crossOver(g,g.A,g.B,Math.abs(x)>.3?Math.sign(x):-g.hand,0)}};
 // the skill stick: the way he flicks it. One into the next has to be a different one, and it takes breath; on defence it is a quick slide across him
 let br=1,lm='',lmT=-9,ch=0,ld=0;S.skill=(x,y)=>{if(!g||g.res||phase!=='live'||g.shot)return;const s=Math.abs(x)>.38?Math.sign(x):0;
  if(g.turn===1){if(s&&S.t-ld>.6&&br>.12&&!(g.B.stun>0)&&!(g.B.air>=0)){ld=S.t;br-=.12;g.B.vx=s*5.6;g.B.vz*=.5;SND.tone(170,.05,.04);S.haptic(8)}else if(!s&&y<-.4)R.reach(g);return}
  const w=y<-.38?'back':s?(s===g.hand?'hesi':'cross'):y>.5?'spin':'fake';if(g.A.busy>.07)return;if(g.cd>0){if(w===lm||br<.16||S.t-lmT<.24)return;g.cd=0;br-=.14;ch++}else ch=0;
  const ok=w==='back'?R.stepBack(g,g.A):w==='hesi'?R.hesi(g,g.A,g.B,0):w==='cross'?R.crossOver(g,g.A,g.B,s,0):w==='spin'?R.spin(g,g.A,g.B,-g.hand,0):R.fake(g,g.A,g.B);if(!ok)return;if(w==='fake')P[0].fk=.36;lm=w;lmT=S.t;S.haptic(10);if(ch)S.pop(`COMBO x${ch+1}`,_a.set(g.A.x,2.1,g.A.z).clone(),'good')};
 const breathe=dt=>{br=clamp(br+dt/9,0,1);S.energy(g&&!g.res&&phase==='live'?br:null)};
 S.pads([{a:'act',label:'SHOOT'},{a:'act2',label:'CROSS'}]);S.stick(true);
 S.onDown=()=>{if(!S.touch)S.act.down()};S.onUp=()=>{if(!S.touch)S.act.up()};S.onMove=()=>{};
 // ---------------------------------------------------------------- the ball in the air
 S.duelUp=(k,st)=>{phase='live';fly=null;grab=null;g.turn=0;g.res=null;g.shot={kind:k,st,t:0,d:2,two:false,need:.52,by:0};up(P[0])};   // test hook
 const arc=(from,tx,tz,th)=>{const dx=tx-from.x,dz=tz-from.z,r=Math.hypot(dx,dz)||.01,H=RIM-from.y;let t=th;while(r*Math.tan(t)-H<r*.12&&t<1.5)t+=.03;const v=Math.sqrt(G9*r*r/(2*Math.cos(t)**2*Math.max(.01,r*Math.tan(t)-H)));return V(dx/r*Math.cos(t)*v,Math.sin(t)*v,dz/r*Math.cos(t)*v)};
 const launch=()=>{const s=g.shot,p=P[g.turn],from=ball.position.clone();if(s.block){const d=P[1-g.turn];fly={p:from,v:V((g.B.x-g.A.x)*-.6+g.B.vx*.45,1.2,Math.abs(g.A.z-g.B.z)*2+5.5),t:0,maxY:from.y,block:true};SND.thud();S.shake(.05);S.haptic(60);fans.cheer(.8);return}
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
  if(g.s[0]>g.s[1]){k++;SND.cheer(1.3);S.confetti(V(0,3,2),140);if(k>=OP.length){finish();return}foe_(k).then(()=>{if(S.alive)start()});phase='idle';S.call('YOU WIN','good',`${g.s[0]}-${g.s[1]}. ${OP[k].n} is next`);return}finish()};
 const foe_=async n=>{const f=await player('basketball',['#b91c1c','#7c3aed','#0f766e','#c2410c','#111827'][n],['#f8fafc','#fde047','#f8fafc','#fef3c7','#facc15'][n],OP[n].num,'',undefined,BODY[n]);await new Promise(r=>setTimeout(r,1500));scene.remove(P[1].a.obj);P[1].a=f;scene.add(f.obj);f.play('idle');P[1].st=''};
 const finish=()=>{if(phase==='done')return;phase='done';S.stick(false);S.after(()=>GM.finish(k,k>=OP.length?'You beat all five. The court is yours.':`${k?`You beat ${OP.slice(0,k).map(o=>o.n).join(', ')}. `:''}${OP[k].n} took you ${g.s[1]}-${g.s[0]}.`),900)};
 // ---------------------------------------------------------------- bodies: legs from the recorded run, the rest posed by what he is doing
 const RG=rig({g:()=>g,ball,fly:()=>fly,shot:()=>g.shot,legs:p=>[P[1-p.s].a],style:(p,q)=>p.s?({set:['set','set2','set2','set','pull2'][k],pull:['pull','pull','pull2','pull','pull2'][k]})[q]||q:q==='pull'?'pull2':q}),{man,carry,up}=RG,_w=V(0,0,0),_l=V(0,0,0),_r=V(0,0,0);
 S.focus=()=>camP.length()+1.6;
 const CK=fixed(1/120);const frame=(dt,t)=>{if(!g)return;const ax=S.axis();axis={x:clamp(ax.x,-1,1),y:clamp(ax.y,-1,1)};breathe(dt);
  if(window.__bfs3dAuto&&phase==='live')bot(dt);
  if(phase==='live'){CK.run(dt,h=>{if(!g.res)R.step(g,h,axis)},()=>[g.A,g.B]);
   if(g.ev.length){for(const e of g.ev){if(e==='spun'){S.pop('SPIN MOVE',V(g.B.x,2.1,g.B.z),'gold');fans.cheer(.4)}else if(e==='ankles'){S.pop('ANKLES!',V(g.B.x,2.1,g.B.z),'gold');fans.cheer(.6);SND.cheer(.4)}else if(e==='sitting')S.pop('HE IS SITTING ON IT',V(g.B.x,2.2,g.B.z),'bad');else if(e==='cross')SND.tone(140,.05,.05);else if(e==='up'&&g.turn===1)up(P[1]);else if(e==='let')launch()}g.ev.length=0}
   if(meterOn){zt-=dt;if(zt<=0){zt=.07;zones()}if(chg.value>=1.14)letGo()}
   if(g.shot&&!g.shot.done&&g.turn===0&&g.shot.kind==='dunk'&&g.shot.t>=.42){R.release(g,.9);S.grade({windmill:'WINDMILL',tomahawk:'TOMAHAWK',two:'TWO HANDS',reverse:'REVERSE JAM',one:'SLAM'}[g.shot.st]||'SLAM','perfect','')}
   if(g.res&&phase==='live')over();label();pads()}
  CK.show();man(P[g.turn],g.A,g.B,true,dt,t);man(P[1-g.turn],g.B,g.A,false,dt,t);
  if(fly){fly.t+=dt;if(fly.dunk){const u=clamp(fly.t/.16,0,1);ball.position.lerpVectors(fly.from,V(0,RIM+.10,0),u);if(u>=1&&!fly.in){fly.in=1;physics.swish();SND.rim();SND.thud();S.shake(.06);fly={p:V(0,RIM-.05,0),v:V(0,-5,0),t:.6,maxY:9,prevY:0,made:true}}}
   else{const HS=1/480;fly.l=(fly.l||0)+dt;while(fly.l>=HS){fly.l-=HS;step(HS,fly)}ball.position.copy(fly.p);ball.rotation.x-=dt*11;
    if(!g.res&&g.shot){const f=fly;if(f.block&&f.t>.25||f.made&&f.p.y<2.5||!f.made&&f.t>.35&&f.v.y<0&&f.p.y<2.35){g.shot.made=!f.block&&!!f.made;R.settle(g);g.ev.length=0;over()}}}}
  else if(grab){grab.t+=dt;P[grab.who].a.bones.RightHandMiddle1.getWorldPosition(_r);ball.position.lerpVectors(grab.from,_r,clamp(grab.t/.22,0,1))}
  else carry(P[g.turn],g.A,dt,t);
  if(phase==='rest'&&t>wait)nextUp();
  // the camera: over the ball handler's shoulder, always looking at the rim, his feet in the picture
  const A=g.A,ph_=camera.aspect<.9,r=Math.hypot(A.x,A.z)||1,bx=A.x/r,bz=A.z/r,B_=g.B||A,sep=Math.abs(A.x-B_.x),back=(ph_?7.4:5.5)+Math.max(0,sep-1.1)*(ph_?1.25:.35),/* far enough back that both men are in the picture from head to foot, above the buttons on a phone */near=clamp((4-r)/4,0,1);camS=lerp(camS,-(g.hand||1),1-Math.exp(-dt*1.4));const sh=camS*(ph_?.7:1.35)*(1-near*.4),tx=A.x+bx*back*.55+bz*sh,tz=Math.max(A.z+bz*back*.6+back*.55-bx*sh,ph_?5.4:4.9),ty=(ph_?4.0:2.95)+near*.5;   // off the shoulder away from the ball, so the man guarding you and the dribble are both in view
  camP.lerp(_w.set(clamp(tx,-8.6,8.6),ty,Math.min(tz,15.8)),cutC?1:1-Math.exp(-dt*3.2));const see=fly&&!fly.block?.35:0;camL.lerp(_l.set(lerp(ph_?(A.x+B_.x)*.40:A.x*.52,ball.position.x,see),lerp(ph_?.35:.92,ball.position.y*.6+(ph_?.35:1),see),lerp(A.z*.30-1.2,ball.position.z,see)),cutC?1:1-Math.exp(-dt*4));cutC=0;camera.position.copy(camP);camera.lookAt(camL);CK.hide()};
 // test hook: plays both ends well enough to finish a run
 const bot=dt=>{const A=g.A,B=g.B;if(g.turn===0){if(g.shot){if(meterOn&&chg.value>=.9)letGo();return}const c=R.cover(A,B,false),r=Math.hypot(A.x,A.z);axis={x:Math.sin(S.t*2.2)*.9,y:.7};if(S.t%1.3<dt)S.act2.down();if(r<2.6||c<.25&&r<8.5&&g.t>.6||g.clock<1.2)S.act.down()}
  else{const r=Math.hypot(A.x,A.z)||1,tx=A.x-A.x/r*1.1,tz=A.z-A.z/r*1.1;axis={x:clamp((tx-B.x)*3,-1,1),y:clamp(-(tz-B.z)*3,-1,1)};if(g.shot&&g.shot.t>.2&&B.air<0&&!g.shot.j2){g.shot.j2=1;S.act.down()}}};
 S.lens(camera.aspect<.9?56:46,0);S.maxFov=64;S.keep=null;camera.position.copy(camP);camera.lookAt(camL);start();
 return {frame,state:()=>({phase,k,s:g&&g.s,turn:g&&g.turn,res:g&&g.res,g})}}
