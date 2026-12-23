// One on one, the 3D side: the rules and the computer's brain are in street.js. The camera sits behind the man with the ball. You
// steer with the stick, MOVE is a crossover, a step back or a pump fake (whichever way you hold the stick), SHOOT is the shot meter:
// the green is wide when you are open and shrinks as a hand comes up. On defence the same two buttons jump and reach for the steal.
import {THREE,player,recolor,setPose,SND,clamp,lerp,rand} from './core.js';
import * as R from './street.js';
import {offLegs} from './contact.js';
const G9=9.81,RIM=3.048,V=(x,y,z)=>new THREE.Vector3(x,y,z),UP=V(0,1,0);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const BD={HBR:{tall:1.06,muscle:.6},RDG:{tall:1.03,muscle:.45},LAK:{tall:1.01,muscle:.4},IRN:{tall:1.10,weight:.25,muscle:.9,neck:.7},SUN:{tall:1.06,muscle:.6},NTH:{tall:1.08,muscle:.6},RED:{tall:1.09,muscle:.8},BAY:{tall:1.04,muscle:.55}},LEAN={IRN:-.6,LAK:-.3,SUN:.8,BAY:.4,RED:-.4,NTH:.2,RDG:.3,HBR:0};
export async function play({S,scene,camera,GM,me,ball,fans,goal,hud,step,physics}){
 const BODY=[{tall:1.03,weight:.35,muscle:.4},{tall:1.05,weight:0,muscle:.4},{tall:1.04,muscle:.7},{tall:1.09,muscle:.8},{tall:1.13,muscle:1.1,neck:.8,limb:.35}];   // Ty is soft in the middle, the Champ is 6'8" and built
 // in a season it is one man a club: yours against theirs, to eleven, win by two
 const SEA=GM.k==='season',X=GM.opp,OP=SEA?[{n:X.star[0],num:X.star[1],d:X.r>.7?'One of the best in the league.':X.r>.4?'A tough night.':'You should have the edge.',...R.clubMan(X.r,LEAN[X.ab]||0)}]:R.OPP,TO=SEA?{to:11,by:2,cap:15}:{to:7},NM=SEA?GM.mine.star:['Carter',30],ST={pts:0,deep:0,dunks:0,stops:0};
 if(SEA)recolor(me,'basketball',GM.mine.c1,GM.mine.c2,NM[1],GM.mine.ab);
 const foe=await player('basketball',...(SEA?[X.c1,X.c2]:['#b91c1c','#f8fafc']),OP[0].num,SEA?X.ab:'',undefined,SEA?BD[X.ab]:BODY[0]);scene.add(foe.obj);
 const P=[{a:me,s:0,yaw:Math.PI},{a:foe,s:1,yaw:0}];for(const p of P){p.a.obj.position.y=0;p.a.play('idle');p.ph=0;p.sh=0}
 let k=0,g=null,phase='idle',wait=0,fly=null,ph=0,side=1,sideT=1,axis={x:0,y:0},meterOn=false,zt=0,camP=V(0,3.1,14),camL=V(0,1.5,2),said={},grab=null,held=null;
 const chg=S.charge({fill:.62,label:'RELEASE'}),D=GM.D,help=D<.15,_a=V(0,0,0),_b=V(0,0,0);S.arc(chg,()=>[_a.copy(me.obj.position),_b.copy(me.obj.position).setY(me.obj.position.y+1.98)]);
 S.tag(()=>g&&phase!=='done'?_a.copy(me.obj.position).setY(0):null,{n:`${NM[1]} ${NM[0].split(' ').pop().toUpperCase()}`,c:'#38bdf8'});S.tag(()=>g&&phase!=='done'?_b.copy(foe.obj.position).setY(0):null,{n:()=>`${OP[k].num} ${OP[k].n.replace(/^The /,'').toUpperCase()}`,c:'#f87171',ring:false});
 const label=()=>{const o=OP[k];hud(`${o.n} · ${g.s[0]}-${g.s[1]}`);S.board({style:'nba',t:SEA?[{n:GM.mine.name,v:g.s[0],c:GM.mine.c1},{n:X.name,v:g.s[1],c:X.c1}]:[{n:'You',v:g.s[0],c:'#1d4ed8'},{n:o.n.replace(/^The /,''),v:g.s[1],c:'#b91c1c'}],c:[[g.turn===0?'Your ball':'Defend','hi'],[String(Math.max(0,Math.ceil(g.clock))),g.clock<4?'hot clk':'clk']]});goal(k)};
 const pads=()=>{const o=g.turn===0,sh=!!g.shot;S.pad('act',{label:o?'SHOOT':'JUMP',off:!!g.res});S.pad('act2',{label:o?(axis.y<-.5&&Math.abs(axis.x)<.6?'STEP BACK':Math.abs(axis.x)+Math.abs(axis.y)<.3?'FAKE':axis.y>.6&&Math.abs(axis.x)<.55?'SPIN':Math.abs(axis.x)>.3&&Math.sign(axis.x)===g.hand?'HESI':'CROSS'):'STEAL',off:!!g.res||sh&&!o})};
 const start=()=>{const o=OP[k];g=R.match({opp:o,D,rnd:GM.rnd,up:GM.up,...TO});S.call(o.n.toUpperCase(),'gold',`${o.d} ${SEA?'To 11, win by 2':'First to 7'}`);poss(true)};
 const poss=first=>{phase='live';fly=null;grab=null;held=null;meterOn=false;chg.hide();side=1;sideT=1;for(const p of P){const b=p.s===g.turn?g.A:g.B;p.a.moveOut(.15);p.a.mv=null;p.a._from=null;p.a.obj.position.set(b.x,0,b.z);p.yaw=p.s===g.turn?Math.PI:0;p.air=0;p.st='';p.tw=0;p.x_=null;p.kd='';p.mvT=0;p.hang=0;p.a.rate=12;p.a.play('idle',.15)}
  if(!first)S.call(g.turn===0?'YOUR BALL':'GET A STOP',g.turn===0?'gold':'','');
  const T=g.turn===0?(said.o?'':S.touch?'Drag to dribble. MOVE beats him, SHOOT when the green is wide':'Arrows to dribble · Shift for a move · hold Space to shoot'):(said.d?'':S.touch?'Stay between him and the rim. JUMP when he shoots, STEAL when the ball dips':'Stay in front · Space to jump when he shoots · Shift to steal when the ball dips');said[g.turn===0?'o':'d']=1;S.tip(T);if(T)setTimeout(()=>S.alive&&S.tip(''),5200);label();pads()};
 // ---------------------------------------------------------------- your hands on it
 const zones=()=>{const q=g.shot;if(!q||q.done)return;const w=R.green(g,q.kind==='jumper'?q.d:1,R.cover(g.A,g.B,g.B.air>.05&&g.B.air<.62),q.kind)*(help?1.35:1);chg.zones([[.9-w,.9+w,'green'],[.9-w-.06,.9-w,'amber'],[.9+w,.9+w+.06,'amber'],[1.06,1.15,'red']])};
 const letGo=()=>{if(!meterOn)return;meterOn=false;const v=chg.stop();if(!g.shot||g.shot.done)return;const x=.9+(v-.9)/(help?1.35:1),q=R.release(g,x);if(!q)return;if(g.shot.kind!=='dunk')S.read([['Timing',q.tier==='perfect'?'Excellent':q.tier==='good'?(q.e<0?'Slightly early':'Slightly late'):q.e<0?'Early':'Late',q.tier==='perfect'||q.tier==='good'?'good':'bad'],['Coverage',`${q.c>.6?'Smothered':q.c>.3?'Contested':q.c>.1?'Open':'Wide open'} ${Math.round(q.c*100)}%`,q.c>.6?'bad':q.c>.3?'ok':'good'],['Distance',`${Math.round((g.shot.d||0)*3.281)} ft`]],{title:'Shot',bar:q.e/.2});S.grade(g.shot.block?'BLOCKED':q.tier==='perfect'?(g.shot.kind==='dunk'?'SLAM':'EXCELLENT RELEASE'):q.tier==='good'?(q.e<0?'SLIGHTLY EARLY':'SLIGHTLY LATE'):q.e<0?'EARLY':'LATE',q.tier,q.c>.6?'Smothered':q.c>.3?'Contested':'Wide open')};
 S.act={down(){if(!g||g.res||phase!=='live')return;if(g.turn===0){if(R.shoot(g,g.A,g.B)){up(P[0]);if(g.shot.kind!=='dunk'){meterOn=true;chg.start();zones()}}}else if(R.jump(g.B))SND.tone(180,.05,.05)},up(){if(meterOn)letGo()}};
 S.act2={down(){if(!g||g.res||phase!=='live')return;if(g.turn===1){R.reach(g);return}const x=axis.x,y=axis.y;if(y<-.5&&Math.abs(x)<.6)R.stepBack(g,g.A);else if(Math.abs(x)+Math.abs(y)<.3){if(R.fake(g,g.A,g.B)){P[0].fk=.36}}else if(y>.6&&Math.abs(x)<.55)R.spin(g,g.A,g.B,-g.hand,0);else if(Math.abs(x)>.3&&Math.sign(x)===g.hand)R.hesi(g,g.A,g.B,0);else R.crossOver(g,g.A,g.B,Math.abs(x)>.3?Math.sign(x):-g.hand,0)}};
 S.pads([{a:'act',label:'SHOOT'},{a:'act2',label:'CROSS'}]);S.stick(true);
 S.onDown=()=>{if(!S.touch)S.act.down()};S.onUp=()=>{if(!S.touch)S.act.up()};S.onMove=()=>{};
 // ---------------------------------------------------------------- the ball in the air
 const up=p=>{const s=g.shot;p.st=s.kind;p.t0=S.t;p.x_=null;p.kd='';p.mvT=0;p.a.play('idle',.1);if(s.kind==='jumper'){p.js=JS[style(p,s.st)]||JS.set;p.a.move(p.js[0],{at:p.js[1],rate:0,hold:true,root:.2,fade:.12})}
  else{p.fs=s.st;p.hang=s.kind==='dunk'&&(s.st==='two'||s.st==='reverse')?.5:0;p.tw=0;p.lm='layup';p.a.move('layup',{at:-.62,rate:0,hold:true,root:0,fade:.12,skip:'arms'});SND.tone(200,.05,.05)}};
 S.duelUp=(k,st)=>{phase='live';fly=null;grab=null;g.turn=0;g.res=null;g.shot={kind:k,st,t:0,d:2,two:false,need:.52,by:0};up(P[0])};   // test hook
 const arc=(from,tx,tz,th)=>{const dx=tx-from.x,dz=tz-from.z,r=Math.hypot(dx,dz)||.01,H=RIM-from.y;let t=th;while(r*Math.tan(t)-H<r*.12&&t<1.5)t+=.03;const v=Math.sqrt(G9*r*r/(2*Math.cos(t)**2*Math.max(.01,r*Math.tan(t)-H)));return V(dx/r*Math.cos(t)*v,Math.sin(t)*v,dz/r*Math.cos(t)*v)};
 const launch=()=>{const s=g.shot,p=P[g.turn],from=ball.position.clone();if(s.block){const d=P[1-g.turn];fly={p:from,v:V((g.B.x-g.A.x)*-.6+rand(-1,1),1.2,Math.abs(g.A.z-g.B.z)*2+5.5),t:0,maxY:from.y,block:true};SND.thud();S.shake(.05);S.haptic(60);fans.cheer(.8);return}
  if(s.kind==='dunk'){fly={dunk:true,t:0,from};return}
  let tx=0,tz=0;if(!s.made){const m=clamp(Math.abs(s.e)-s.w,.005,.12),r=Math.hypot(from.x,from.z)||1,short=s.e<0||Math.abs(s.e)<.002?1:-1,o=.40+m*2.4;tx=from.x/r*o*short*.8+from.z/r*.16*side;tz=from.z/r*o*short*.8-from.x/r*.16*side}
  const v=arc(from,tx,tz,s.kind==='layup'?1.13:s.d>6?.86:.93);fly={p:from,v,t:0,touched:null,made:false,maxY:from.y,prevY:from.y,miss:!s.made};SND.tone(300,.06,.06)};
 const over=()=>{const w=g.res,mine=g.turn===0,s=g.shot||{c:0,e:0},two=s.two;if(mine&&w==='made'){ST.pts+=two?2:1;ST.deep+=two?1:0;ST.dunks+=s.kind==='dunk'?1:0}else if(!mine&&w!=='made')ST.stops++;phase='rest';wait=S.t+(g.over?1.9:1.25);chg.hide();meterOn=false;
  const T={made:mine?[two?'FROM DOWNTOWN':s.kind==='dunk'?'SLAM DUNK':s.kind==='layup'?'TO THE RACK':'BUCKET','good',`+${two?2:1}`]:[two?'HE HITS A TWO':'HE SCORES','bad','']
   ,miss:mine?['NO GOOD','bad',s&&s.c>.55?'He had a hand in your face: make a move first':s&&s.e<0?'Let go a touch later':'Let go a touch sooner']:['STOP!','good',s&&s.c>.55?'Great contest':'He missed it'],block:mine?['BLOCKED','bad','Beat him first, or step back']:['GET THAT OUT','good','Blocked'],
   steal:['STOLEN!','good','You read it'],strip:['PICKED OFF','bad','He knew that move was coming: mix in a fake or a step back'],poke:['POKED AWAY','bad','Keep the ball moving in front of him'],clock:mine?['SHOT CLOCK','bad','']:['SHOT CLOCK','good','Twelve seconds of defense']}[w];
  S.call(...T);const good=mine===(w==='made')&&(mine||w!=='made');if(good){SND.cheer(w==='made'?.8:.6);fans.cheer(.7)}else SND.groan();S.haptic(good?[25,30,40]:50);if(mine&&w==='made'&&(two||s.kind==='dunk'))S.slowmo(.5,.5);
  if(['steal','strip','poke'].includes(w))grab={t:0,who:mine?1:0,from:ball.position.clone()};P.forEach(p=>{if(p.s===(good?0:1)&&w==='made')p.cel=1});label()};
 const nextUp=()=>{P.forEach(p=>p.cel=0);if(!g.over){R.next(g);poss();return}
  if(SEA){phase='done';S.stick(false);const [x,y]=g.s,w=x>y;S.call(w?'YOU WIN':'FINAL',w?'good':'bad',`${x}-${y}`);if(w){SND.cheer(1.3);S.confetti(V(0,3,2),140)}setTimeout(()=>{if(S.alive)GM.finish({x,y,st:ST},`${w?'You beat':'You lost to'} ${X.star[0]}, ${x}-${y}: ${ST.deep} from deep, ${ST.dunks} dunk${ST.dunks===1?'':'s'}, ${ST.stops} stops on defense.`)},1300);return}
  if(g.s[0]>g.s[1]){k++;SND.cheer(1.3);S.confetti(V(0,3,2),140);if(k>=OP.length){finish();return}foe_(k).then(()=>{if(S.alive)start()});phase='idle';S.call('YOU WIN','good',`${g.s[0]}-${g.s[1]}. ${OP[k].n} is next`);return}finish()};
 const foe_=async n=>{const f=await player('basketball',['#b91c1c','#7c3aed','#0f766e','#c2410c','#111827'][n],['#f8fafc','#fde047','#f8fafc','#fef3c7','#facc15'][n],OP[n].num,'',undefined,BODY[n]);await new Promise(r=>setTimeout(r,1500));scene.remove(P[1].a.obj);P[1].a=f;scene.add(f.obj);f.play('idle');P[1].st=''};
 const finish=()=>{if(phase==='done')return;phase='done';S.stick(false);setTimeout(()=>GM.finish(k,k>=OP.length?'You beat all five. The court is yours.':`${k?`You beat ${OP.slice(0,k).map(o=>o.n).join(', ')}. `:''}${OP[k].n} took you ${g.s[1]}-${g.s[0]}.`),900)};
 // ---------------------------------------------------------------- bodies: legs from the recorded run, the rest posed by what he is doing
 const HOOP=V(0,RIM,0);P.forEach(p=>p.lk=V(0,1,0));const _w=V(0,0,0),_l=V(0,0,0),_r=V(0,0,0);
 // jump shots, each a different recorded one: [move, when it starts, when the ball goes (seconds before its key moment), how long after]
 const JS={set:['jumper',-.66,-.10,.62],set2:['setshot',-.62,-.02,.7],pull:['pullup',-.60,-.03,.6],pull2:['jumper2',-.66,-.02,.6],fade:['jumper2',-.60,-.02,.6]};
 const style=(p,q)=>p.s?({set:['set','set2','set2','set','pull2'][k],pull:['pull','pull','pull2','pull','pull2'][k]})[q]||q:q==='pull'?'pull2':q;
 // the flight of a dribble: from where the hand let it go, off the floor, up into the hand that is waiting for it. u runs 0..1
 const hop=(u,y0,y1)=>u<.5?lerp(y0,.12,(u*2)*(.62+.38*u*2)):lerp(.12,y1,(u*2-1)*(1.38-.38*(u*2-1)));
 const bone=(a,n,v)=>a.bones[n].getWorldPosition(v),palm=(a,R_,v)=>{bone(a,R_?'RightHandMiddle1':'LeftHandMiddle1',v);return v};
 const LEGS={Spine:[0,1,.4]};
 const man=(p,b,o,off,dt,t)=>{const a=p.a,sp=Math.hypot(b.vx,b.vz),s=g.shot,shooting=off&&s&&!g.res||off&&p.st;const rim=Math.atan2(-b.x,-b.z);let want=off?(sp>1.1?Math.atan2(b.vx,b.vz):rim):Math.atan2(o.x-b.x,o.z-b.z);
  // he keeps his chest toward the rim as he slides sideways, and never turns his back
  if(off){want=rim+clamp(wrap(want-rim),-1.0,1.0);if(shooting)want=rim}
  // a defender who has to run opens his hips to where he is going
  else if(sp>1.2&&b.air<0&&!(b.stun>0)){const go=Math.atan2(b.vx,b.vz),d=wrap(go-want),sd=d>0?1:-1,slip=want+wrap(go-sd*1.35-want);want+=clamp(wrap(slip-want),-.75,.75)}
  p.yaw+=clamp(wrap(want-p.yaw),-dt*(off?8:10),dt*(off?8:10));const fx=Math.sin(p.yaw),fz=Math.cos(p.yaw),fw=b.vx*fx+b.vz*fz,lt=b.vx*fz-b.vz*fx;   // speed ahead and to his left
  let y=0,turn=0;p.x=b.x;p.z=b.z;a.lookK=1;
  if(off&&p.st==='jumper'){const M=a.mv,J=p.js;if(M&&s&&M.name===J[0]){const u=clamp(s.t/s.need,0,1);if(!s.done)M.t=Math.max(0,M.m.key/M.m.fps+lerp(J[1],J[2],u<1?u*u*(3-2*u):1));else if(M.hold){M.hold=false;M.rate=1;M.end=M.m.key/M.m.fps+J[3];M.fade=.22}setPose(a,{},0);
    if(s.st==='fade'){p.fd=lerp(p.fd||0,s.done&&s.t>s.need+.35?0:.24,1-Math.exp(-dt*6))}}else if(!M||M.out)p.st=''}
  else if(off&&(p.st==='layup'||p.st==='dunk'))y=finishAt(p,b,s,dt);
  else if(!off&&b.air>=0){const J=clamp(b.air/.70,0,1);y=.52*4*J*(1-J);if(a.mv&&!a.mv.out)a.moveOut(.08);a.play('idle',.08);setPose(a,{Spine:[0,1,.08],hR:[-.12,2.3,.34],hL:[.34,1.75,.36],eR:[-1,.1,.2],eL:[1,.1,.2],upR:[0,.1,-1],upL:[0,.1,-1],gR:0,gL:0,RightUpLeg:[-.10,-1,.10],RightLeg:[0,-1,-.45],LeftUpLeg:[.10,-1,.02],LeftLeg:[0,-1,-.35]},1);a.rate=18}
  else if(p.cel){if(a.mv&&!a.mv.out)a.moveOut(.25);a.play('idle',.2);a.rate=9;setPose(a,'celebrate',1)}
  else if(off&&!g.res)handle(p,b,sp,fw,lt,dt,t);
  else if(!off&&!g.res){a.rate=14;const h=b.stun>0;
   if(h){if(a.mv&&!a.mv.out)a.moveOut(.1);a.play('idle',.12);const f=Math.sin(t*17)*.22;setPose(a,{Spine:[clamp(b.vx*.12,-.4,.4),1,.55],hR:[-.6,.95+f*.4,.2],hL:[.6,1.05-f*.4,.1],eR:[-1,-.4,-.4],eL:[1,-.4,-.4],RightUpLeg:[-.30,-1,.5+f],RightLeg:[-.04,-1,-.45],LeftUpLeg:[.30,-1,.4-f],LeftLeg:[.04,-1,-.45]},1)}
   else if(sp>.7){// recorded defensive slides, to either side; flat out he turns and runs
    if(fw>3.4&&fw>Math.abs(lt)*1.6)a.gait('sprint',sp);else a.gait(lt>0?'slide_m':'slide',Math.max(sp,1.5));setPose(a,{},0)}
   else{if(a.mv&&!a.mv.out)a.moveOut(.22);a.play('idle',.16);const br=Math.sin(t*2.2)*.012,q=Math.sin(t*5)*.03;setPose(a,{Spine:[0,1,.44+br],Head:[0,1,.05],hR:[-.72,1.40+q,.30],hL:[.66,1.10-q,.46],eR:[-1,-.5,-.3],eL:[1,-.5,-.3],upR:[-.2,.3,-1],upL:[.2,.2,-1],gR:.08,gL:.08,RightUpLeg:[-.36,-1,.62+q],RightLeg:[-.04,-1,-.58],LeftUpLeg:[.36,-1,.62-q],LeftLeg:[.04,-1,-.58]},1)}}
  else{a.rate=9;if(a.mv&&!a.mv.out)a.moveOut(.3);if(sp>1.1)a.stride(sp,fw<-.4);else a.play('idle',.2);setPose(a,{Spine:[0,1,.12]},.6)}
  if(!(off&&p.st==='jumper'&&s&&s.st==='fade'))p.fd=lerp(p.fd||0,0,1-Math.exp(-dt*6));
  a.obj.position.set(b.x,y,b.z);a.obj.rotation.set(0,p.yaw+(p.tw||0),0);p.y=y;a.balance=y<.02;a.look=off?(s||g.res?HOOP:p.lk.set(o.x,1.5,o.z)):fly?ball.position:p.lk.set(o.x,1.25,o.z);if(off&&b.kind==='spin'||p.tw)a.look=null;a.update(dt);if(p.fd>.01){a.model.rotation.x-=p.fd;a.obj.updateMatrixWorld(true)}};
 // the ball handler: a recorded dribble for the way he is moving, and a recorded move for each thing he can do with it
 const MV_={cross:['cross',1.7,.22,.27,.50,.46],tween:['tween',1.7,.14,.23,.52,.02],back:['back',1.7,.26,.34,.62,-.30],spin:['spin',1.9,.12,.45,.80,.30],hesi:['cross',1.5,.12,9,9,.4]};
 const handle=(p,b,sp,fw,lt,dt,t)=>{const a=p.a,R_=g.hand>0,m=R_?'':'_m',mine=g.turn===0;a.rate=14;p.fk=Math.max(0,(p.fk||0)-dt);
  const kd=b.busy>0?b.kind:'';if(kd&&kd!==p.kd){// a new move: which clip, which way round, and when the ball leaves one hand and reaches the other
   if(kd==='cross'||kd==='spin'){const st=kd==='spin'?'spin':b.st||'cross',Q=MV_[st],mir=st==='cross'?!R_:R_;a.move(Q[0]+(mir?'_m':''),{at:-ALLKEY(Q[0])+Q[2]*.6,rate:Q[1],root:0,fade:.10});p.x_={t:0,a:!R_,rel:Q[2]*.35/Q[1]+.02,got:(Q[4]-Q[2]*.6)/Q[1],z:Q[5]};p.mvT=(st==='spin'?.62:.42)}
   else if(kd==='hesi'){a.move('cross'+(R_?'_m':''),{at:-ALLKEY('cross'),rate:1.4,root:0,fade:.10,end:-.10});p.mvT=.22}
   else if(kd==='fake'){a.move('fake',{at:-.42,rate:2.3,root:0,fade:.08,end:.12});p.mvT=.34}
   else if(kd==='back'){p.mvT=.30;a.move('start'+m,{at:.1,rate:-1.3,root:0,fade:.10})}}
  p.kd=kd;p.mvT=Math.max(0,(p.mvT||0)-dt);
  const lo=g.ai.load>0&&!mine&&!g.ai.feint,shk=g.ai.load>0&&!mine&&g.ai.feint?Math.sin(t*26)*.16:0;
  if(p.mvT>0&&a.mv&&!a.mv.out){setPose(a,{},0)}
  else{const side=Math.abs(lt)>Math.abs(fw)*1.3&&sp>.5&&sp<2.4;const near=Math.hypot(P[1-p.s].x-b.x,P[1-p.s].z-b.z)<2.1;a.gait(sp<.45||lo||shk?(near?'driblow':'dribstand')+m:fw<-.5&&!side?'dribback'+m:side&&(lt>0)===R_?'dribside'+m:sp>2.5?'dribrun'+m:'dribwalk'+m,sp,{max:1.6});
   // the dip before he crosses over (steal it now), and the shoulder shake that is only a fake
   setPose(a,lo?{Spine:[0,1,.72]}:shk?{Spine:[shk,1,.40]}:{},lo||shk?1:0);if(a.mv)a.mv.skip=lo||shk?LOW:null}};
 const LOW=new Set(['Spine']),ALLKEY=n=>({cross:.35,tween:.35,back:.425,spin:.575})[n];
 // going to the rim: the recorded layup for the legs and the leap, with the finish worked out by his hands: a finger roll, a reverse, a
 // floater, or one of five dunks. b is where the rules have him, s the shot
 const finishAt=(p,b,s,dt)=>{const a=p.a,dk=p.st==='dunk',st=p.fs,u=s?s.t:9,rel=dk?.42:s?s.need:.52,M=a.mv,ph=u<rel?u/rel:1+(u-rel);
  if(!M||M.name!==p.lm){p.st='';p.tw=0;return 0}
  // the recording: from the gather to the top of his jump, then down
  M.t=Math.max(0,M.m.key/M.m.fps+(ph<1?lerp(-.62,-.02,ph):Math.min(1.05,(ph-1)*(p.hang>0?.25:1.05))));if(u>rel+.95&&!(p.hang>0)){a.moveOut(.25);p.st='';p.tw=0;return 0}
  const L=clamp((a.mvPos?a.mvPos.y:1)-1.0,0,1),up=clamp((ph-.35)/.65,0,1),e=up*up*(3-2*up),dn=clamp((ph-1)/.22,0,1),bo=dk?.20*L/.7:0,base=L;p.tw=0;let hR,hL,sp_=[0,1,.10],eR=[-.8,-.3,.1],eL=[.9,-.5,.1];const R=(x,y,z)=>[x,y+base,z];
  if(!dk){if(st==='reverse'){p.tw=e*1.7*(p.x>0?-1:1);hR=ph<1?R(lerp(-.1,-.26,e),lerp(1.05,2.2,e),lerp(.34,.10,e)):R(-.28,2.15,.05);hL=R(.34,1.3,.3)}
   else if(st==='floater'){hR=ph<1?R(-.14,lerp(1.1,2.12,e),lerp(.34,.30,e)):R(-.12,2.15,.42);hL=ph<.7?R(.10,lerp(1.1,1.7,e),.32):R(.4,1.4,.2)}
   else{hR=ph<1?R(-.12,lerp(1.05,2.26,e),lerp(.36,.40,e)):R(-.12,2.2,.48);hL=ph<.55?R(.12,lerp(1.05,1.6,e),.36):R(.44,1.5,.24)}}
  else{const c=clamp((ph-.30)/.50,0,1),f=clamp((ph-.80)/.20,0,1),ce=c*c*(3-2*c),fe=f*f;p.hang=Math.max(0,(p.hang||0)-(ph>=1?dt:0));
   if(st==='one'||st==='tomahawk'){const B_=st==='tomahawk'?-.34:-.08;hR=ph<1?R(lerp(-.16,-.24,ce),lerp(1.05,2.18,ce)-(st==='tomahawk'?.30*ce*(1-fe):0)+.14*fe,lerp(lerp(.32,B_,ce),.46,fe)):R(-.18,2.32-dn*.55,.50);hL=R(.46,1.45,.18);sp_=[0,1,lerp(-.12*ce,.28,fe)]}
   else if(st==='windmill'){const an=lerp(-.4,-6.1,clamp((ph-.12)/.80,0,1)),r=.62;hR=ph<1?R(-.30,1.52-Math.cos(an)*r*-1*-1+0,.12+Math.sin(-an)*r):R(-.18,2.3-dn*.5,.50);if(ph>.88)hR=R(-.2,lerp(1.95,2.32,fe),lerp(.2,.48,fe));hL=R(.50,1.4,.05);sp_=[0,1,lerp(-.1*ce,.25,fe)]}
   else{const rev=st==='reverse';if(rev)p.tw=e*2.75*(p.x>0?-1:1);const z=rev?lerp(.25,-.30,fe):lerp(lerp(.30,-.05,ce),.46,fe),yy=lerp(1.05,2.15,ce)+.17*fe;hR=ph<1?R(-.15,yy,z):R(-.17,2.32-(p.hang>0?0:dn*.5),rev?-.28:.48);hL=ph<1?R(.15,yy,z):R(.17,2.32-(p.hang>0?0:dn*.5),rev?-.28:.48);sp_=[0,1,rev?lerp(0,-.18,fe):lerp(-.10*ce,.26,fe)]}}
  a.rate=30;setPose(a,{Spine:sp_,hR,hL,eR,eL,gR:.35,gL:.3},1);return bo};
 // ---------------------------------------------------------------- the ball: dribbled, carried up, in flight
 const loc=(p,b,v)=>{const fx=Math.sin(p.yaw),fz=Math.cos(p.yaw),x=v.x-b.x,z=v.z-b.z;return [x*fz-z*fx,v.y,x*fx+z*fz]},glo=(p,b,q,v)=>{const fx=Math.sin(p.yaw),fz=Math.cos(p.yaw);return v.set(b.x+q[0]*fz+q[2]*fx,q[1],b.z-q[0]*fx+q[2]*fz)};
 const under=(p,b,R_,v)=>{palm(p.a,R_,v);const q=loc(p,b,v);q[1]-=.115;q[2]+=.03;return q};
 const bounce=y=>{SND.tone(92,.05,.10,'sine',60)};
 const carry=(p,b,dt,t)=>{const a=p.a,s=g.shot,fx=Math.sin(p.yaw),fz=Math.cos(p.yaw),hs=g.hand>0;
  if(s&&!s.done||p.st||(b.kind==='fake'&&p.mvT>0)){p.x_=null;p.bf=null;palm(a,true,_r);palm(a,false,_l);const one=p.st==='layup'||p.st==='dunk'?s&&s.t>.24&&!['two','reverse'].includes(p.st==='dunk'?p.fs:''):false;_w.copy(one?_r:_l.lerp(_r,.6));_w.y+=p.st==='dunk'?.05:.10;_w.x+=fx*.05;_w.z+=fz*.05;ball.position.lerp(_w,1-Math.exp(-dt*34));return}
  let q;const X=p.x_;
  if(X){X.t+=dt;const u=clamp((X.t-X.rel)/(X.got-X.rel),0,1);if(X.t<=X.rel||!X.f)X.f=under(p,b,X.a,_w);const to=under(p,b,!X.a,_r);if(X.t<=X.rel)q=X.f;else{if(!X.b&&u>.5){X.b=1;bounce()}q=[lerp(X.f[0],to[0],u),hop(u,X.f[1],to[1]),lerp(X.f[2],to[2],u)+(X.z-(X.f[2]+to[2])/2)*4*u*(1-u)]}if(u>=1){p.x_=null;p.bf=null;p.held=.05}}
  else{const V=a.mv,h=under(p,b,hs,_w);p.held=Math.max(0,(p.held||0)-dt);
   if(V&&V.loop&&V.m.rel!=null&&!p.held){const T=(V.m.n-1)/V.m.fps,ph=(V.t/T-V.m.rel/(V.m.n-1)+1)%1,air=clamp(.40*V.rate/T,.42,.66);if(ph<air){if(!p.bf||ph<(p.pf||0))p.bf={f:h.slice()};const u=ph/air;if(u>.5&&!p.bf.b){p.bf.b=1;bounce()}q=[lerp(p.bf.f[0],h[0],u),hop(u,p.bf.f[1],h[1]),lerp(p.bf.f[2],h[2],u)+.12*4*u*(1-u)]}else{q=h;p.bf=null}p.pf=ph}
   else q=h}
  glo(p,b,q,_w);const near=ball.position.distanceToSquared(_w)<.6;if(near)ball.position.lerp(_w,1-Math.exp(-dt*46));else ball.position.lerp(_w,1-Math.exp(-dt*20));offLegs(P[1-p.s].a,ball.position,.12);offLegs(a,ball.position,.12);ball.rotation.x-=dt*6};
 S.focus=()=>camP.length()+1.6;
 const frame=(dt,t)=>{if(!g)return;const ax=S.axis();axis={x:clamp(ax.x,-1,1),y:clamp(ax.y,-1,1)};
  if(window.__bfs3dAuto&&phase==='live')bot(dt);
  if(phase==='live'){for(let q=0,n=Math.max(1,Math.ceil(dt/.012));q<n&&!g.res;q++)R.step(g,dt/n,axis);
   if(g.ev.length){for(const e of g.ev){if(e==='spun'){S.pop('SPIN MOVE',V(g.B.x,2.1,g.B.z),'gold');fans.cheer(.4)}else if(e==='ankles'){S.pop('ANKLES!',V(g.B.x,2.1,g.B.z),'gold');fans.cheer(.6);SND.cheer(.4)}else if(e==='sitting')S.pop('HE IS SITTING ON IT',V(g.B.x,2.2,g.B.z),'bad');else if(e==='cross')SND.tone(140,.05,.05);else if(e==='up'&&g.turn===1)up(P[1]);else if(e==='let')launch()}g.ev.length=0}
   if(meterOn){zt-=dt;if(zt<=0){zt=.07;zones()}if(chg.value>=1.14)letGo()}
   if(g.shot&&!g.shot.done&&g.turn===0&&g.shot.kind==='dunk'&&g.shot.t>=.42){R.release(g,.9);S.grade({windmill:'WINDMILL',tomahawk:'TOMAHAWK',two:'TWO HANDS',reverse:'REVERSE JAM',one:'SLAM'}[g.shot.st]||'SLAM','perfect','')}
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
