// Three on three, the 3D side: trio.js has the rules and the brains, hands.js the ball handler's body. You are the man with
// the ball, or the man guarding it. SHOOT is the meter, MOVE the dribble moves, PASS goes where you point (hold it to call for a screen).
import {clock as fixed} from './clock.js';
import {THREE,player,recolor,setPose,SND,clamp,lerp,clubMan,POSES} from './core.js';
import * as S1 from './street.js';
import * as R from './trio.js';
import {rig,steady} from './hands.js';
import {clearOf} from './contact.js';
const G9=9.81,RIM=3.048,V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),H=Math.hypot,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const mmss=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
/* men: {a:[you, two team-mates], b:[three]}: {n, no, a:{sho,fin,def,spd}, h, m (the club's own record of him)} */
export async function play({S,scene,camera,GM,me,ball,fans,hud,step,physics,men}){S.warm=true;
 const X=GM.opp,Y=GM.mine,D=GM.D;recolor(me,'basketball',Y.c1,Y.c2,men.a[0].no,Y.ab);
 const BIG=m=>{const o=m.a.fin+m.a.def-m.a.sho-m.a.spd;return o>16?{tall:1.12,muscle:.85,weight:.16,neck:.7,limb:.25}:o>-4?{tall:1.07,muscle:.65,weight:.05}:{tall:1.03,muscle:.5}};
 const A=[me,...await Promise.all([men.a[1],men.a[2],...men.b].map((m,i)=>clubMan('basketball',{...m.m,no:m.no},i<2?Y.c1:X.c1,i<2?Y.c2:X.c2,i<2?Y.ab:X.ab,BIG(m))))];
 const P=A.map((a,i)=>({a,i,yaw:i<3?Math.PI:0,yw:0}));for(const p of P){if(p.i)scene.add(p.a.obj);p.a.obj.position.y=0;p.a.play('idle');p.a.rate=12}
 const NM=m=>m.n.split(' ').pop().toUpperCase();let g=null,fl=null,phase='idle',axis={x:0,y:0},meterOn=false,zt=0,cp=V(0,5.4,16),cl_=V(0,1,3),said={},tgt=null,tT=0,hold=0,held=false,last='',calls=0,oT=-9,cutC=0;
 const chg=S.charge({fill:.62,label:'RELEASE'}),_a=V(),_b=V(),_w=V(),_c=V(),mine=()=>g.P[g.me];S.arc(chg,()=>{const q=P[g.A?g.A.i:0].a.obj.position;return [_a.copy(q),_b.copy(q).setY(q.y+1.98)]});
 S.tag(()=>g&&!g.over&&P[g.me]?_a.copy(P[g.me].a.obj.position).setY(0):null,{n:()=>`${men.a[g.me].no} ${NM(men.a[g.me])}`,c:'#38bdf8'});
 S.tag(()=>g&&g.turn===0&&g.mode==='ball'&&!g.shot&&tgt?_b.copy(P[tgt.i].a.obj.position).setY(0):null,{n:'PASS',c:'#facc15',ring:false});
 // the arc lights up when the ball has to go back past it
 const arcM=(()=>{const r=S1.ARC,c=S1.CORNER,a0=Math.acos(c/r),L=[[c,-.8]];for(let i=0;i<=48;i++){const a=a0+(Math.PI-2*a0)*i/48;L.push([Math.cos(a)*r,Math.sin(a)*r])}L.push([-c,-.8]);const pos=[],ix=[];L.forEach(([x,z],i)=>{const l=H(x,z)||1,k=.09/l;pos.push(x*(1-k),.012,z*(1-k),x*(1+k),.012,z*(1+k));if(i)ix.push(i*2-2,i*2-1,i*2,i*2-1,i*2+1,i*2)});const q=new THREE.BufferGeometry();q.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));q.setIndex(ix);const m=new THREE.Mesh(q,new THREE.MeshBasicMaterial({color:'#facc15',transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false}));scene.add(m);return m})();
 const JV=['set','set2','set2','set','pull2'],RG=rig({g:()=>g,ball,of:o=>P[o.i],fly:()=>fl,shot:p=>p.q||null,legs:p=>P.filter(q=>q!==p&&H(q.x-p.x,q.z-p.z)<1.5).map(q=>q.a),style:(p,q)=>q==='set'?(p.i?JV[(men[p.i<3?'a':'b'][p.i%3].no)%5]:'set'):q==='pull'?(p.i%2?'pull':'pull2'):q}),{man,carry,up,leap}=RG;
 const label=()=>{const s=`${g.s}|${Math.ceil(g.T)}|${Math.ceil(g.clock)}|${g.turn}|${g.mode==='loose'}`;if(s===last)return;last=s;GM.say({x:g.s[0],y:g.s[1]});hud(`${g.s[0]}-${g.s[1]} · ${g.ot?'OT':mmss(Math.ceil(g.T))}`);const n=S.ui.clientWidth<1000;S.board({style:'nba',t:[{n:n?Y.ab:Y.name,v:g.s[0],c:Y.c1},{n:n?X.ab:X.name,v:g.s[1],c:X.c1}],c:[[g.ot?`OT to ${g.ot}`:mmss(Math.ceil(g.T)),g.T<20&&!g.ot?'hot clk':'hi'],[String(Math.max(0,Math.ceil(g.clock))),g.clock<4?'hot clk':'clk']]})};
 let ps='';const pads=()=>{const o=g.turn===0,sh=!!g.shot,L=g.mode==='loose',M=o&&!L?(g.clear?'DRIBBLE':axis.y<-.5&&Math.abs(axis.x)<.6?'STEP BACK':Math.abs(axis.x)+Math.abs(axis.y)<.3?'FAKE':axis.y>.6&&Math.abs(axis.x)<.55?'SPIN':Math.abs(axis.x)>.3&&Math.sign(axis.x)===g.hand?'HESI':'CROSS'):'STEAL',k=[o,L,M,sh,g.clear]+'';if(k===ps)return;ps=k;S.pad('act',{label:o&&!L?'SHOOT':'JUMP',off:o&&g.clear&&!L});S.pad('act2',{label:M,off:L||sh&&!o||o&&g.clear});S.pad('act3',{label:o&&!L?'PASS':'SWITCH',off:sh&&o})};
 const once=(k,t)=>{if(said[k]||!t)return;said[k]=1;S.tip(t);clearTimeout(once.t);once.t=setTimeout(()=>S.alive&&S.tip(''),5200)};
 // ---------------------------------------------------------------- your hands
 const help=D<.15,W=()=>S1.green(g,g.shot.kind==='jumper'?g.shot.d:1,g.cov(g.A),g.shot.kind)*(help?1.35:1),zones=()=>{const q=g.shot;if(!q||q.done)return;const w=W();chg.zones([[.9-w,.9+w,'green'],[.9-w-.06,.9-w,'amber'],[.9+w,.9+w+.06,'amber'],[1.06,1.15,'red']])};
 const letGo=()=>{if(!meterOn)return;meterOn=false;const v=chg.stop();if(!g.shot||g.shot.done)return;const q=S1.release(g,.9+(v-.9)/(help?1.35:1));if(!q)return;const s=g.shot;S.read([['Timing',q.tier==='perfect'?'Excellent':q.tier==='good'?(q.e<0?'Slightly early':'Slightly late'):q.e<0?'Early':'Late',q.tier==='perfect'||q.tier==='good'?'good':'bad'],['Coverage',`${q.c>.6?'Smothered':q.c>.3?'Contested':q.c>.1?'Open':'Wide open'} ${Math.round(q.c*100)}%`,q.c>.6?'bad':q.c>.3?'ok':'good'],['Distance',`${Math.round((s.d||0)*3.281)} ft`]],{title:'Shot',bar:q.e/.2});S.grade(s.block?'BLOCKED':q.tier==='perfect'?'EXCELLENT RELEASE':q.tier==='good'?(q.e<0?'SLIGHTLY EARLY':'SLIGHTLY LATE'):q.e<0?'EARLY':'LATE',q.tier,q.c>.6?'Smothered: find the open man':q.c>.3?'Contested':'Wide open')};
 const can=()=>g&&!g.over&&phase==='live',off=()=>g.turn===0&&g.mode==='ball';
 S.act={down(){if(!can())return;if(off()){if(g.clear){S.pop('PAST THE ARC FIRST',V(g.A.x,2.2,g.A.z),'bad');return}if(g.live&&S1.shoot(g,g.A,g.B)){begin(g.A);if(g.shot.kind!=='dunk'){meterOn=true;chg.start();zones()}}}else if(g.turn===1||g.mode==='loose'){if(R.jumpMe(g))SND.tone(180,.05,.05)}},up(){if(meterOn)letGo()}};
 S.act2={down(){if(!can())return;if(g.turn===1){R.reachMe(g);return}if(!off()||g.clear||!g.live)return;const x=axis.x,y=axis.y,a=g.A,b=g.B;if(y<-.5&&Math.abs(x)<.6)S1.stepBack(g,a);else if(Math.abs(x)+Math.abs(y)<.3)R.fakeMe(g);else if(y>.6&&Math.abs(x)<.55)S1.spin(g,a,b,-g.hand,0);else if(Math.abs(x)>.3&&Math.sign(x)===g.hand)S1.hesi(g,a,b,0);else S1.crossOver(g,a,b,Math.abs(x)>.3?Math.sign(x):-g.hand,0)}};
 S.act3={down(){if(!can())return;if(g.turn===1||g.mode==='loose'){if(R.switchMe(g))SND.tone(620,.03,.04);return}hold=.001},up(){if(hold>0&&hold<.30&&off()){const q=R.mateAt(g,axis.x,axis.y);if(q)R.pass(g,q)}hold=0}};
 let bodyOn=false;S.act4={down(){bodyOn=true;if(can()&&g.turn===1)once('b','Stand still with BODY held and let him run into you: that is a charge, and your ball')},up(){bodyOn=false}};
 S.skill=(x,y)=>{if(!can())return;const k=R.flick(g,x,y);if(k){S.haptic(10);if(k==='side')S.grade('SIDE STEP','good','');else if(k==='euro'){S.grade('EURO STEP','good','Shoot it or pass it');fans.cheer(.25)}else if(k==='drop')S.grade('DROP STEP','good','')}};
 S.keys={KeyE:'act3',KeyF:'act4'};S.pads([{a:'act',label:'SHOOT'},{a:'act2',label:'CROSS'},{a:'act3',label:'PASS'},{a:'act4',label:'BODY'}]);S.stick(true);
 S.onDown=()=>{if(!S.touch)S.act.down()};S.onUp=()=>{if(!S.touch)S.act.up()};S.onMove=()=>{};
 // ---------------------------------------------------------------- shots: up, away, and what the rim does with them
 const begin=b=>{const p=P[b.i];p.q=g.shot;p.two=0;up(p)};
 const arcTo=(f,tx,tz,th)=>{const dx=tx-f.x,dz=tz-f.z,r=H(dx,dz)||.01,h=RIM-f.y;let t=th;while(r*Math.tan(t)-h<r*.12&&t<1.5)t+=.03;const v=Math.sqrt(G9*r*r/(2*Math.cos(t)**2*Math.max(.01,r*Math.tan(t)-h)));return V(dx/r*Math.cos(t)*v,Math.sin(t)*v,dz/r*Math.cos(t)*v)};
 const launch=()=>{const s=g.shot,b=g.A,f=ball.position.clone(),side=b.x>0?-1:1;if(s.block){const d=s.bk;SND.thud();S.shake(.05);S.haptic(60);const k=H(b.x-d.x,b.z-d.z)||1;R.blocked(g,{x:f.x,y:Math.max(2.1,f.y),z:f.z,vx:(b.x-d.x)/k*2.2+d.vx*.45,vy:1.2+Math.max(0,d.air>=0?.5:0),vz:(b.z-d.z)/k*2.2+d.vz*.45+.8});return}
  if(s.kind==='dunk'){fl={dunk:1,t:0,from:f};return}let tx=0,tz=0;if(!s.made){const m=clamp(Math.abs(s.e)-s.w,.005,.12),r=H(f.x,f.z)||1,sh=s.e<0||Math.abs(s.e)<.002?1:-1,o=.40+m*2.4;tx=f.x/r*o*sh*.8+f.z/r*.16*side;tz=f.z/r*o*sh*.8-f.x/r*.16*side}
  fl={p:f,v:arcTo(f,tx,tz,s.kind==='layup'?1.13:s.d>6?.86:.93),t:0,touched:null,made:false,maxY:f.y,prevY:f.y,miss:!s.made};SND.tone(300,.06,.06)};
 const FS=1/480,flyShot=dt=>{fl.t+=dt;if(fl.dunk){const u=clamp(fl.t/.16,0,1);ball.position.lerpVectors(fl.from,_w.set(0,RIM+.10,0),u);if(u>=1){physics.swish();SND.rim();SND.thud();S.shake(.06);fl=null;R.made(g);if(g.b)Object.assign(g.b,{x:0,y:RIM-.05,z:0,vy:-4.5});ball.position.y=RIM-.05}return}
  const f=fl,down=()=>f.made&&f.p.y<2.62||!f.made&&f.t>.35&&f.v.y<0&&(f.p.y<2.86||H(f.p.x,f.p.z)>1&&f.touched);f.l=(f.l||0)+dt;while(f.l>=FS&&!down()){f.l-=FS;step(FS,f)}ball.position.copy(f.p);ball.rotation.x-=dt*11;if(down()){fl=null;const b={x:f.p.x,y:f.p.y,z:f.p.z,vx:f.v.x,vy:f.v.y,vz:f.v.z};if(f.made){R.made(g);if(g.b)Object.assign(g.b,b)}else{g.shot.made=false;R.missed(g,b)}}};
 // ---------------------------------------------------------------- bodies without the ball
 const ARMS={hR:[-.21,1.10,.33],hL:[.23,1.16,.31],eR:[-.55,-.7,-.55],eL:[.55,-.7,-.55]},LOWB={RightUpLeg:[-.26,-1,.42],RightLeg:[-.03,-1,-.40],LeftUpLeg:[.26,-1,.42],LeftLeg:[.03,-1,-.40]};
 const at=(p,b,want,y,dt,sp=9)=>{p.yaw+=clamp(wrap(want-p.yaw),-dt*sp,dt*sp);p.a.obj.position.set(b.x,y,b.z);p.a.obj.rotation.set(0,p.yaw,0);p.a.balance=y<.02;p.a.update(dt)};
 const local=(p,v,o)=>{const s=Math.sin(p.yaw),c=Math.cos(p.yaw),x=v.x-p.x,z=v.z-p.z,q=[x*c-z*s,v.y-(o||0),x*s+z*c];q[0]=clamp(q[0],-.5,.5);q[1]=clamp(q[1],.35,2.35);q[2]=clamp(q[2],.18,.58);/* (a ball still on its way: hands ready at the chest, and out to meet it as it arrives) */const n=clamp((2.8-H(v.x-p.x,v.z-p.z))/1.7,0,1);return [q[0]*n,lerp(1.34,q[1],n),lerp(.34,q[2],n)]};
 const stop=(a,f=.2)=>{if(a.mv&&!a.mv.out)a.moveOut(f);a.play('idle',f)};
 const free=(p,b,dt,t)=>{p.a.reach=null;const a=p.a,sp=H(b.vx,b.vz),dir=Math.atan2(b.vx,b.vz),bw=Math.atan2(ball.position.x-b.x,ball.position.z-b.z),y=R.jumpY(b);p.x=b.x;p.z=b.z;a.look=ball.position;
  const inc=g.mode==='pass'&&g.ps.q===b&&g.ps.t>g.ps.T-.42,L=g.mode==='loose';
  if(b.air>=0){stop(a,.08);a.rate=18;setPose(a,L?{Spine:[0,1,.02],hR:[-.16,2.26,.26],hL:[.16,2.26,.26],eR:[-1,.1,.2],eL:[1,.1,.2],upR:[0,.1,-1],upL:[0,.1,-1],gR:0,gL:0,RightUpLeg:[-.10,-1,.10],RightLeg:[0,-1,-.45],LeftUpLeg:[.10,-1,.02],LeftLeg:[0,-1,-.35]}:{},L?1:0);if(!L)leap(a,clamp(b.air/.70,0,1));at(p,b,bw,y,dt);return}
  if(b.set){stop(a,.12);a.rate=16;setPose(a,{Spine:[0,1,.10],hR:[.05,1.26,.27],hL:[-.05,1.18,.30],eR:[-1,-.4,.1],eL:[1,-.4,.1],gR:.5,gL:.5,RightUpLeg:[-.32,-1,.18],RightLeg:[-.05,-1,-.24],LeftUpLeg:[.32,-1,.18],LeftLeg:[.05,-1,-.24]},1);const o=g.B||b;at(p,b,Math.atan2(o.x-b.x,o.z-b.z),0,dt);return}
  if(b.stun>.1){stop(a,.1);a.rate=14;const f=Math.sin(t*17)*.2;setPose(a,{Spine:[clamp(b.vx*.1,-.35,.35),1,.45],hR:[-.55,1.05+f*.3,.24],hL:[.55,1.1-f*.3,.2],eR:[-1,-.4,-.4],eL:[1,-.4,-.4],...LOWB},1);at(p,b,p.yaw,0,dt);return}
  if(p.pt>0){// the pass: two hands from the chest, or over the top
   p.pt-=dt;stop(a,.14);a.rate=30;const u=.56-p.pt,w=clamp(u/.11,0,1),e_=clamp((u-.10)/.11,0,1),bk=clamp((u-.30)/.26,0,1),b2=bk*bk*(3-2*bk),e=e_*(1-.7*b2),lob=p.lob,hy=lob?lerp(lerp(lerp(1.2,1.98,w),2.04,e),1.18,b2):lerp(lerp(1.18,1.36,w),1.14,b2),hz=lob?lerp(lerp(.30,.04,w),.44,e):lerp(lerp(.36,.24,w),.62,e);setPose(a,{Spine:[0,1,.10-.10*w*(1-e_)*(lob?1:0)+.20*e],hR:[-.13-.06*b2,hy,hz],hL:[.13+.06*b2,hy,hz],eR:[-1,-.5,0],eL:[1,-.5,0],gR:.1,gL:.1,RightUpLeg:[-.12,-1,.10],RightLeg:[0,-1,-.24],LeftUpLeg:[.12,-1,.10+.3*e],LeftLeg:[0,-1,-.30]},1);at(p,b,Math.atan2(p.fx-b.x,p.fz-b.z),0,dt,16);return}
  const near=L&&H(ball.position.x-b.x,ball.position.z-b.z)<1.1&&ball.position.y<2.3,reach=inc||near,of=b.t===g.turn&&!L;
  const face=sp>2.6&&!inc?dir:of||L?bw:Math.atan2(g.P[b.as].x*.5+ball.position.x*.5-b.x,g.P[b.as].z*.5+ball.position.z*.5-b.z);const fx=Math.sin(p.yaw),fz=Math.cos(p.yaw),fw=b.vx*fx+b.vz*fz,lt=b.vx*fz-b.vz*fx;
  if(steady(p,'go',sp>.6?1:0,dt,sp>1.2?0:.25)){a.rate=12;const w=steady(p,'m',Math.abs(lt)>Math.abs(fw)*1.4?(lt>0?'slide_m':'slide'):sp>3?'sprint':fw<-.3?'back':'on',dt);if(w[0]==='s')a.gait(w,w==='sprint'?sp:Math.max(sp,1.5));else{if(a.mv&&!a.mv.out)a.moveOut(.2);a.stride(sp,w==='back')}if(reach){const q=local(p,ball.position);setPose(a,{hR:[q[0]-.10,q[1],q[2]],hL:[q[0]+.10,q[1],q[2]],eR:[-1,-.5,-.1],eL:[1,-.5,-.1],gR:0,gL:0},1)}else setPose(a,{},0);}
  else{stop(a,.18);a.rate=11;const br=Math.sin(t*2.1+p.i)*.012;if(reach){const q=local(p,ball.position),low=q[1]<.9;setPose(a,{Spine:[0,1,low?.95:.2],hR:[q[0]-.10,q[1],q[2]],hL:[q[0]+.10,q[1],q[2]],eR:[-1,-.5,-.1],eL:[1,-.5,-.1],gR:0,gL:0,...LOWB},1)}
   else if(of&&p.open>0)setPose(a,{Spine:[0,1,.10],hR:[-.34,1.98,.16],eR:[-1,.2,.1],hL:[.26,1.10,.34],eL:[1,-.6,-.2],gR:.1,gL:.2,RightUpLeg:[-.18,-1,.16],RightLeg:[0,-1,-.20],LeftUpLeg:[.18,-1,.16],LeftLeg:[0,-1,-.20]},1);
   else if(of)setPose(a,{Spine:[0,1,.18+br],...ARMS,gR:.25,gL:.25,RightUpLeg:[-.20,-1,.26],RightLeg:[-.02,-1,-.30],LeftUpLeg:[.20,-1,.26],LeftLeg:[.02,-1,-.30]},1);
   else setPose(a,{Spine:[0,1,.34+br],Head:[0,1,.05],hR:[-.60,1.26,.32],hL:[.60,1.16,.38],eR:[-1,-.5,-.3],eL:[1,-.5,-.3],gR:.1,gL:.1,...LOWB},1)}
  at(p,b,face,0,dt)};
 // he has just caught it or picked it up: both hands on it, knees bent, eyes on the rim
 const grip=(p,b,dt)=>{const a=p.a;p.x=b.x;p.z=b.z;stop(a,.1);a.rate=18;setPose(a,{Spine:[0,1,.20],hR:[-.12,1.22,.34],hL:[.12,1.22,.34],eR:[-1,-.5,-.2],eL:[1,-.5,-.2],gR:.2,gL:.2,...LOWB},1);a.look=RG.HOOP;at(p,b,Math.atan2(-b.x,-b.z),R.jumpY(b),dt,10)};
 // ---------------------------------------------------------------- what happened
 const cheer=(k,w)=>{SND.cheer(k);fans.cheer(w)};
 const said_=e=>{const k=Array.isArray(e)?e[0]:e,i=Array.isArray(e)?e[1]:0,us=i<3,q=g.P[i];
  if(k==='check'){for(const p of P){const b=g.P[p.i];p.a.moveOut(.12);p.a._from=null;p.a.obj.position.set(b.x,0,b.z);p.yaw=b.t===g.turn?Math.atan2(-b.x,-b.z):Math.atan2(g.P[b.as].x-b.x,g.P[b.as].z-b.z);p.q=null;p.st='';p.tw=0;p.x_=null;p.kd='';p.mvT=0;p.hang=0;p.pt=0;p.two=0;p.x=b.x;p.z=b.z}fl=null;chg.hide();meterOn=false;S.blink();cutC=1;if(calls++)S.call(i===0?'YOUR BALL':'GET A STOP',i===0?'gold':'','Checked at the top')}
  else if(k==='up'){if(g.turn===1)begin(g.A)}else if(k==='let')launch();
  else if(k==='cross')SND.tone(140,.05,.05);else if(k==='spun'||k==='ankles'){const b=g.B||g.A;if(b)S.pop(k==='spun'?'SPIN MOVE':'ANKLES!',V(b.x,2.1,b.z),g.turn?'bad':'gold');fans.cheer(.5)}else if(k==='sitting')S.pop('HE IS SITTING ON IT',V(g.B.x,2.2,g.B.z),'bad');
  else if(k==='pass'){const p=P[i],s=g.ps;p.pt=.56;p.fx=s.tx;p.fz=s.tz;p.lob=s.lob;p.two=.24;SND.tone(230,.03,.04)}else if(k==='catch'){SND.tone(170,.04,.06);const p=P[i];p.two=.16;p.x_=null;p.kd='';p.st='';p.q=null;ps=''}
  else if(k==='got'){const p=P[i];p.two=e[3]?.10:.26;p.x_=null;p.kd='';p.st='';p.q=null;SND.thud();if(!e[3]&&us&&e[2]){S.pop('OFFENSIVE BOARD',V(q.x,2.2,q.z),'good');fans.cheer(.4)}else if(!e[3]&&us)S.pop('REBOUND',V(q.x,2.2,q.z),'good');if(us&&g.clear)once('c',S.touch?'Your ball: take it past the arc, or PASS it out':'Your ball: dribble past the arc, or pass out with E')}
  else if(k==='cleared'){if(us)once('o',S.touch?'Flick on the right of the screen for your moves. Push the stick past its ring to sprint. Hold BODY to back a man down':'I J K L (or the right stick) are your moves · Q sprints · F backs a man down · E passes, hold it for a screen');else once('d',S.touch?'Stay between him and the rim. JUMP when he shoots, SWITCH to take another man':'Stay in front · J and L lunge, I puts your hands up · Space jumps · Shift steals on the dip · F stands your ground')}
  else if(k==='screen'){if(us)S.pop('SCREEN COMING',V(q.x,2.2,q.z),'gold')}else if(k==='hit'){SND.thud();S.shake(.012);if(us){S.pop('SCREEN!',V(g.P[e[2]].x,2.2,g.P[e[2]].z),'good')}}
  else if(k==='bump'){const v=e[3],A_=P[i],B_=P[e[2]],a_=g.P[i],b_=g.P[e[2]],w=clamp((v-1.2)/3.4,.2,1);for(const [m,o,n] of [[A_,a_,b_],[B_,b_,a_]]){m.bmp=Math.max(m.bmp||0,w);const dx=o.x-n.x,dz=o.z-n.z,l=H(dx,dz)||1;m.hx=(dx*Math.cos(m.yaw)-dz*Math.sin(m.yaw))/l}SND.tone(105,.05,.05+.06*w,'sine',70);if(v>3.2){SND.thud();S.shake(.010*w);if(i===g.me||e[2]===g.me)S.haptic(24)}}
  else if(k==='charge'){S.call(us?'CHARGE!':'OFFENSIVE FOUL',us?'good':'bad',us?'You stood your ground: your ball':'He was set. Go round him');us?cheer(.7,.6):SND.groan();S.shake(.02);S.haptic(60);meterOn=false;chg.hide()}
  else if(k==='combo'){if(us&&g.turn===0)S.pop(e[2]>2?'COMBO x'+(e[2]+1):'COMBO',V(q.x,2.2,q.z),'gold')}else if(k==='euro'&&!us)S.pop('EURO STEP',V(q.x,2.2,q.z),'bad');
  else if(k==='pick'||k==='steal'){grab(i);S.call(us?'STOLEN!':'TURNOVER',us?'good':'bad',k==='pick'?(us?'You read the pass':'He was sitting in the lane'):us?'You took it off him':e[2]==='strip'?'He knew that move was coming':e[2]==='poke'?'Keep the ball moving in front of him':'');us?cheer(.6,.7):SND.groan();S.haptic(us?[25,30,40]:50);chg.hide();meterOn=false}
  else if(k==='reach')S.pop('REACHED',V(q.x,2.1,q.z),'bad');
  else if(k==='block'){S.call(us?'GET THAT OUT':'BLOCKED',us?'good':'bad',us?`${men.a[i].n} got it`:'Beat him first, or find the open man');us?cheer(.8,.8):SND.groan()}
  else if(k==='made'){const two=e[2]===2,dk=e[4]==='dunk',who=men[us?'a':'b'][i%3],as=e[3]!=null?men[us?'a':'b'][e[3]%3]:null;S.call(us?(two?'FROM DOWNTOWN':dk?'SLAM DUNK':e[4]==='layup'?'TO THE RACK':'BUCKET'):two?'THEY HIT A TWO':dk?'THEY SLAM IT':'THEY SCORE',us?'good':'bad',`${i===0?'You':who.n}${as?`, from ${e[3]===0?'you':as.n}`:''} · +${e[2]}`);if(us){cheer(.8,.7);S.haptic([25,30,40]);if(two||dk)S.slowmo(.55,.4)}else SND.groan()}
  else if(k==='miss'){if(us)SND.groan()}else if(k==='bounce')SND.tone(92,.05,.10,'sine',60);else if(k==='out')S.call('OUT OF BOUNDS','','');else if(k==='clock')S.call('SHOT CLOCK',i===0?'bad':'good',i===0?'Twelve seconds go fast':'Twelve seconds of defense');
  else if(k==='ot')S.call('OVERTIME','gold','First to score two');else if(k==='end')finish()};
 let tk=null;const grab=i=>{const p=P[i];p.nt=.55;tk={t:0,f:ball.position.clone()};p.two=.22;p.x_=null;p.kd='';p.st='';p.q=null};
 const finish=()=>{if(phase==='done')return;phase='done';S.stick(false);chg.hide();S.tip('');const [x,y]=g.s,w=x>y,b=g.P[0].bx;S.call(w?'YOU WIN':'FINAL',w?'good':'bad',`${x}-${y}${g.ot?' in overtime':''}`);if(w){cheer(1.3,1.2);S.confetti(V(0,3,2),140,[Y.c1,Y.c2,'#ffffff'])}else SND.groan();
  const NN=(n,w)=>`${n} ${w}${n===1?'':'s'}`,top=g.P.slice(1,3).sort((a,b)=>b.bx.pts-a.bx.pts)[0];S.after(()=>{if(S.alive)GM.finish({x,y,ot:!!g.ot,st:{...b}},`You: ${NN(b.pts,'point')}, ${NN(b.reb,'rebound')}, ${NN(b.ast,'assist')}${b.stl+b.blk?`, ${[b.stl?b.stl+' steal'+(b.stl>1?'s':''):'',b.blk?b.blk+' block'+(b.blk>1?'s':''):''].filter(Boolean).join(' and ')}`:''}. ${men.a[top.i].n} added ${top.bx.pts}.`)},1500)};
 // ---------------------------------------------------------------- the camera: high over half court, sliding with the ball, the whole floor in view
 const cam=dt=>{const b=ball.position,ph=camera.aspect<.9,wide=camera.aspect>1.5,x=clamp(b.x,-6,6),z=clamp(b.z,0,9);_a.set(x*(ph?.56:.40),(ph?8.2:wide?4.1:4.9)+z*.07,(ph?15.6:wide?11.6:12.8)+z*(ph?.36:.40));_b.set(x*(ph?.64:.50),ph?.6:1.2,lerp(.9,z,.40));const k=cutC?1:1-Math.exp(-dt*2.6);cutC=0;cp.lerp(_a,k);cl_.lerp(_b,k);camera.position.copy(cp);camera.lookAt(cl_)};
 S.focus=()=>14;S.crewA=A;
 const CK=fixed(1/120);const frame=(dt,t)=>{if(!g)return;const ax=S.axis();axis={x:clamp(ax.x,-1,1),y:clamp(ax.y,-1,1),s:S.sprint(),f:bodyOn};S.energy(g.over||phase!=='live'?null:g.P[g.me].en);if(window.__bfs3dAuto&&phase==='live')bot(dt);
  if(hold>0){hold+=dt;if(hold>=.30&&off()){hold=0;R.callScreen(g,H(axis.x,axis.y)>.4?R.mateAt(g,axis.x,axis.y):null)||SND.tone(120,.03,.04)}}
  if(!g.over)CK.run(dt,h=>{if(g.over)return;R.step(g,h,axis);for(let q=0;q<60&&g.ev.length;q++)said_(g.ev.shift())},()=>[...g.P,g.b,g.ps]);else for(let q=0;q<60&&g.ev.length;q++)said_(g.ev.shift());CK.show();
  if(meterOn){if(!g.shot){meterOn=false;chg.hide()}else{zt-=dt;if(zt<=0){zt=.07;zones()}if(chg.value>=1.14)letGo()}}
  if(g.shot&&!g.shot.done&&g.turn===0&&g.shot.kind==='dunk'&&g.shot.t>=.42){S1.release(g,.9);S.grade({windmill:'WINDMILL',tomahawk:'TOMAHAWK',two:'TWO HANDS',reverse:'REVERSE JAM',one:'SLAM'}[g.shot.st]||'SLAM',g.shot.block?'bad':'perfect','');for(let q=0;q<9&&g.ev.length;q++)said_(g.ev.shift())}
  // who would you pass to right now, and who is open enough to call for it
  tT-=dt;if(tT<=0){tT=.12;tgt=off()&&g.live?R.mateAt(g,axis.x,axis.y):null;for(const p of P){const b=g.P[p.i];if(g.mode==='ball'&&!g.clear&&b.t===g.turn&&b!==g.A){const l=R.look(g,g.A,b);p.open=l.v>.85&&l.gap>.1?.4:Math.max(0,(p.open||0)-.12)}else p.open=0}}
  for(const p of P){const b=g.P[p.i];if(p.q&&p.q!==g.shot)p.q.t+=dt;
   if(p.st){const o=g.P[b.as];if(!p.q)p.st='';else{man(p,b,o,true,dt,t);if(!p.st)p.q=null;continue}}
   if(g.mode==='ball'&&b===g.A&&!(p.pt>0)&&!(g.shot&&g.shot.done)){if(p.two>0&&!g.shot||!g.live&&g.wait>0&&H(b.vx,b.vz)<.4){if(p.two<=0)p.two=.02;p.st='';grip(p,b,dt);if(!g.live)p.two=.05}else{p.two=0;man(p,b,g.B,true,dt,t)}}
   else if(g.mode==='ball'&&b===g.B&&g.live&&!g.clear&&b.t!==g.turn)man(p,b,g.A,false,dt,t);
   else{p.tw=0;free(p,b,dt,t)}}
  if(fl)flyShot(dt);else if(g.mode==='loose'){const b=g.b;ball.position.set(b.x,b.y,b.z);ball.rotation.x-=dt*8}
  else if(g.mode==='pass'){const s=g.ps;if(s.t<0||s.x==null){carry(P[s.p.i],s.p,dt,t);s.o=ball.position.clone()}else{const u=clamp(s.t/.09,0,1);_w.set(s.x,s.y,s.z);if(s.o&&u<1)_w.lerpVectors(s.o,_w,u);ball.position.copy(_w);ball.rotation.x-=dt*14;const l=s.T-s.t;if(l<.10){const a=P[s.q.i].a;RG.palm(a,true,_a);RG.palm(a,false,_b);_a.lerp(_b,.5);ball.position.lerp(_a,(1-l/.10)*.7)}clearOf(A,ball.position,.12)}}
  else if(g.mode==='ball')carry(P[g.A.i],g.A,dt,t);
   // a ball that is taken goes from one hand to the other: knocked loose, low, and picked up, not there at once
   if(tk){tk.t+=dt;const u=tk.t/.34;if(u>=1||g.mode!=='ball')tk=null;else{const e=u*u*(3-2*u);_w.copy(ball.position);ball.position.lerpVectors(tk.f,_w,e);ball.position.y=Math.max(.12,ball.position.y-.30*Math.sin(Math.PI*u))}}
  arcM.material.opacity=lerp(arcM.material.opacity,g.clear&&g.turn===0&&g.mode!=='loose'?.55+.3*Math.sin(t*6):0,Math.min(1,dt*6));
  label();pads();cam(dt);CK.hide()};
 // test hook: the same brain that runs the other side, with an ordinary release
 const bot=()=>{if(!g.auto){g.auto=1;g.human=window.__bfs3dHuman||{err:.05,rt:.30}}if(g.turn===0&&g.shot&&!g.shot.done&&!P[g.A.i].q)begin(g.A)};
 g=R.match({a:men.a,b:men.b,D,up:GM.up,rnd:GM.rnd,first:0});if(window.__bfs3dSecs)g.T=window.__bfs3dSecs;phase='live';
 S.lens(camera.aspect<.9?52:44,0);S.maxFov=66;S.keep=null;camera.position.copy(cp);camera.lookAt(cl_);S.call(`${GM.game.home?X.name+' AT '+Y.name:Y.name+' AT '+X.name}`.toUpperCase(),'gold',`${GM.game.label}. Three on three, to 21`);
 return {frame,state:()=>({phase:g.over?'done':phase,s:g.s,turn:g.turn,g})}}
