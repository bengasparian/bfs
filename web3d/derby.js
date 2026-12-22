// Home Run Derby (baseball, 3D): ten pitches under the lights. Tap ON the ball as it reaches the plate. When you tap sets your
// timing (early pulls it, late pushes it the other way); where you tap, against the ball, sets the launch (tap under the ball and
// you lift it, over it and you roll it over). Exit velocity, launch angle and distance are worked out the way Statcast reports
// them, and the ball flies with drag and backspin lift fitted to real carry (103 mph at 28 degrees goes about 405 feet).
// Take a ball outside the zone and you get the pitch back. Three homers in a row earns a golden ball worth double.
import {THREE,stage,lvD,player,setPose,SND,clamp,lerp,rand} from './core.js';
import {FT,fence,BR,ZONE} from './ballgame.js';
import {park,ballAndZone,hitter,onMound,REL,SET,LOAD,SWING} from './ballpark.js';
const G=9.81,KD=.0056,KL=.0012;
const PITCH=[{n:'Fastball',k:1,brk:[0,0]},{n:'Changeup',k:.84,brk:[0,-1.5]},{n:'Curveball',k:.8,brk:[1.2,-6.5]},{n:'Cutter',k:.95,brk:[-2.6,-.8]},{n:'Sinker',k:.97,brk:[1.8,-3.2]}];
export async function start(el,done,hud){
 const S=await stage(el,{bg:'#02040c',bloom:.38,exposure:1.02,fov:38,hfov:30,envI:.6,env:'night',ground:'#4a3a28'});const {scene,camera}=S;scene.fog=new THREE.Fog('#02040c',90,260);
 const {fans}=park(S,{board:(c,w,h)=>{const g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,'#ff4fd8');g.addColorStop(1,'#22d3ee');c.fillStyle=g;c.font='italic 900 150px "Barlow Condensed",Impact,sans-serif';c.textAlign='center';c.fillText('BFS',w/2,190);c.font='900 92px "Barlow Condensed",Impact,sans-serif';c.fillStyle='#f8fafc';c.fillText('HOME RUN DERBY',w/2,330);}});
 const {ball,trail,add:trailAdd,reset:trailReset}=ballAndZone(scene);
 const pitcher=await player('pitcher','#b91c1c','#f8fafc',Math.floor(rand(11,59)));scene.add(pitcher.obj);const P0=onMound(pitcher);
 const _kh=new THREE.Vector3(0,1.95,0),_kp=a=>[a.obj.position,a.obj.position.clone().add(_kh)];S.keep=()=>hit&&hit.t>.15?[]:[].concat(_kp(batter),_kp(pitcher)).filter(Boolean);   // keep the players on screen
 const batter=await player('baseball','#1d4ed8','#f8fafc',27,'BFS');scene.add(batter.obj);const HT=hitter(S,batter);HT.stance(0);
 let LV=1,D=0,n=0,hrs=0,pts=0,streak=0,longest=0,phase='intro',pitch=null,swing=null,hit=null,resT=0,res=null,takes=0,gold=false,waitT=0;
 const bug=()=>{S.bug(`PITCH ${Math.min(n+1,10)} OF 10${gold?' · GOLDEN BALL':''}`,`${hrs} HR · ${pts} PTS`);hud(`Pitch ${Math.min(n+1,10)}/10 · ${hrs} HR · ${pts} pts`)};
 const camHome=()=>{if(camera.aspect<.9){camera.position.set(-.42,1.8,5.0);camera.lookAt(-.5,.9,-12)}else{camera.position.set(.2,1.72,4.3);camera.lookAt(-.2,1.0,-12)}};   // on a tall phone he stands further back and left, so the batter fits
camHome();
 const newPitch=()=>{const lvl=n/9;const nn=n+Math.round(D*6),types=nn<2?[0]:nn<4?[0,1]:nn<6?[0,1,2]:[0,1,2,3,4];const type=types[Math.floor(Math.random()*types.length)];const P=PITCH[type];
  const mph=lerp(60+D*14,79+D*16,lvl)*P.k*rand(.97,1.03);const inZ=Math.random()<.8-D*.15;
  const tgt=inZ?new THREE.Vector3(rand(-.17,.17),rand(.58,1.0),0):new THREE.Vector3((Math.random()<.5?-1:1)*rand(.32,.45),rand(.35,1.25),0);
  const p0=P0.clone(),T=p0.distanceTo(tgt)/(mph*.44704),a=new THREE.Vector3(P.brk[0],P.brk[1]-G,0);
  const v0=tgt.clone().sub(p0).sub(a.clone().multiplyScalar(.5*T*T)).divideScalar(T);
  pitch={type,mph,inZ:Math.abs(tgt.x)<ZONE.w/2+BR&&tgt.y>ZONE.lo-BR&&tgt.y<ZONE.hi+BR,p0,v0,a,T,t:-1.25,tgt,thrown:false};bug();S.tip(n===0?'Tap ON the ball as it reaches the plate':D<.5?`${P.n} coming`:'')};   // the pitch is called out only at the lower levels: reading it yourself is the skill
 const ballAt=t=>pitch.p0.clone().addScaledVector(pitch.v0,t).addScaledVector(pitch.a,.5*t*t);
 const toScreen=v=>{const p=v.clone().project(camera),r=S.renderer.domElement.getBoundingClientRect();return {x:(p.x+1)/2*r.width,y:(1-p.y)/2*r.height,h:r.height}};
 const doSwing=p=>{if(phase!=='pitch'||swing||!pitch)return;swing={t:0,at:pitch.t+SWING,tap:p,b0:HT.bt};S.tip('');const sc=toScreen(ballAt(pitch.T)),off=clamp((p.y-sc.y)/(sc.h*.1),-2,2);HT.swinging=true;HT.aim(ballAt(pitch.T).add(new THREE.Vector3(0,-off*.09,0)));SND.swish()};
 S.onDown=p=>doSwing(p);
 // on a keyboard: a marker you steer with the arrows shows where the barrel will go; the space bar swings through it
 const pci=new THREE.Mesh(new THREE.RingGeometry(.075,.092,36),new THREE.MeshBasicMaterial({color:'#facc15',transparent:true,opacity:.9,depthTest:false}));pci.renderOrder=9;pci.position.set(0,(ZONE.lo+ZONE.hi)/2,.01);pci.visible=!S.touch;scene.add(pci);
 S.act={down:()=>{const sc=toScreen(pci.position);doSwing({x:sc.x,y:sc.y,h:sc.h})}};
 const fly=(ev,la,phi,from)=>{const v=ev*.44704,a=phi*Math.PI/180,l=la*Math.PI/180;return {p:from?from.clone():new THREE.Vector3(.1,.9,-.2),v:new THREE.Vector3(Math.sin(a)*Math.cos(l)*v,Math.sin(l)*v,-Math.cos(a)*Math.cos(l)*v),t:0,ev,la,phi,landed:false,hr:false,wall:false}};
 const accel=(v,h)=>{const s=v.length(),hz=Math.hypot(v.x,v.z)||1;
  // drag against the motion; backspin lift at right angles to it, in the vertical plane of the flight
  const lift=new THREE.Vector3(-v.x/hz*v.y,hz,-v.z/hz*v.y).normalize().multiplyScalar(KL*s*s);v.addScaledVector(v,-KD*s*h).addScaledVector(lift,h);v.y-=G*h};
 const stepFly=(f,h)=>{accel(f.v,h);f.p.addScaledVector(f.v,h);
  const r=Math.hypot(f.p.x,f.p.z),phi=Math.atan2(f.p.x,-f.p.z)*180/Math.PI;
  if(!f.landed&&!f.hr&&Math.abs(phi)<=45&&r>=fence(phi)){if(f.p.y>2.44)f.hr=true;else if(!f.wall){f.wall=true;f.v.x*=-.3;f.v.z*=-.3;f.p.addScaledVector(new THREE.Vector3(f.p.x,0,f.p.z).normalize(),-.1);SND.thud()}}
  if(f.p.y<BR){if(!f.landed)f.landed=true;f.p.y=BR;f.v.y*=-.35;f.v.x*=.6;f.v.z*=.6}};
 // the distance Statcast would report: where the flight would come down on the field
 const project=(ev,la,phi,from)=>{const f=fly(ev,la,phi,from);for(let i=0;i<4000&&f.p.y>0;i++){accel(f.v,.005);f.p.addScaledVector(f.v,.005)}return Math.hypot(f.p.x,f.p.z)/FT};
 const result=(kind,big,sub)=>{res=kind;resT=S.t;S.call(big,kind==='hr'?'gold':kind==='ball'?'good':'bad',sub)};
 const contact=()=>{const pb=ballAt(pitch.T),sc=toScreen(pb);const tap=swing.tap;const e=swing.at-pitch.T;        // e > 0: late
  // forgiving on a phone: your thumb only needs to land near the ball (a big target), and the timing window is a quarter second
  const dy=(tap.y-sc.y)/(sc.h*.1),dx=(tap.x-sc.x)/(sc.h*.16);const reach=Math.hypot(dx,dy*.8);
  const ms=Math.round(Math.abs(e)*1000);
  if(Math.abs(e)>.13-D*.04||reach>1.15-D*.25){S.grade(Math.abs(e)>.13-D*.04?(e<0?'WAY EARLY':'WAY LATE'):reach>1.15-D*.25&&dy<0?'SWUNG OVER IT':'SWUNG UNDER IT','bad',Math.abs(e)>.13-D*.04?`${e<0?'Early':'Late'} by ${ms} ms`:'Tap right on the ball');return false}
  // contact quality: timing matters most, then how square you hit it. Tuned to derby hitters: a well-timed swing is 105-112 mph off
  // the bat, a perfect one up to 117, and the launch angle sits in the home-run window (24-34 degrees) when you tap the middle of the ball
  // chasing a pitch out of the zone: you can still hit it, but never square (a real hitter's discipline is part of the game)
  const chase=!pitch.inZ,sq=clamp((1-Math.abs(dy)*.3-Math.pow(Math.abs(e)/.13,1.5)*.45-Math.abs(dx)*.08)*(chase?.72:1),0,1);
  const ev=Math.round(clamp(72+45*Math.pow(sq,.85),45,118)),la=Math.round(clamp(27+dy*30,-25,75)),phi=Math.round(e/.13*44);   // no dice: the same swing gives the same ball
  const tq=Math.abs(e)<.025?'PERFECT TIMING':Math.abs(e)<.06?'ON TIME':e<0?'A BIT EARLY':'A BIT LATE';
  const cq=sq>.82&&la>=20&&la<=36?'BARRELED':la>45?'GOT UNDER IT':la<8?'TOPPED IT':sq>.6?'SOLID CONTACT':'OFF THE END';
  if(chase&&cq!=='BARRELED'){S.grade('CHASED A BALL','ok',`Out of the zone · ${ev} mph off the bat. Let those go: a taken ball doesn't use a pitch`)}else
  S.grade(cq==='BARRELED'?'BARRELED!':tq,cq==='BARRELED'||(sq>.85&&Math.abs(e)<.025)?'perfect':sq>.55?'good':'ok',`${cq==='BARRELED'?tq.toLowerCase():cq.toLowerCase()} · ${ev} mph off the bat`);
  hit=fly(ev,la,phi,pb);hit.ft=Math.round(project(ev,la,phi,pb));ball.visible=true;trailReset();SND.crack();S.shake(.05);
  if(sq>.8&&la>18&&la<40)S.slowmo(.35,.5);return true};
 const stance=()=>{HT.stance(.4);pitcher.move('pitch',{at:-1.3,rate:0,hold:true,fade:.5})};
 const nextPitch=()=>{n++;bug();if(n>=10){finish();return}phase='wait';waitT=S.t;ball.visible=false;hit=null;stance();swing=null;pitch=null;camHome();trail.visible=false};
 S.onFrame=(dt,t)=>{
  {const a=S.axis();if(!swing&&(a.x||a.y))pci.position.set(clamp(pci.position.x+a.x*dt*.95,-.6,.6),clamp(pci.position.y+a.y*dt*.95,.25,1.4),.01);pci.visible=!S.touch&&!hit&&(phase==='wait'||phase==='pitch')}
  if(swing){swing.t+=dt;HT.bt=swing.t<SWING?lerp(swing.b0,0,swing.t/SWING):Math.min(.72,HT.bt+dt)}else if(phase==='pitch'&&pitch)HT.bt=clamp(pitch.t-pitch.T,SET,LOAD);else HT.bt=Math.max(SET,HT.bt-dt*.7);
  HT.put();
  pitcher.update(dt);batter.update(dt);HT.hold(dt);fans.update(t,dt);
  if(phase!=='pitch'&&pitcher.mv&&pitch)pitcher.mv.t+=dt;   // he finishes his follow-through
  if(phase==='wait'&&t-waitT>.9){phase='pitch';newPitch()}
  if(phase==='pitch'&&pitch){pitch.t+=dt;
   if(pitcher.mv)pitcher.mv.t=Math.max(0,pitcher.mv.m.key/pitcher.mv.m.fps+pitch.t+REL);
   if(pitch.t<0){ball.visible=pitch.t>-.62;pitcher.bones.RightHandMiddle1.getWorldPosition(ball.position)}   // in his hand until he lets it go
   if(window.__bfs3dAuto&&!swing&&pitch.t>=pitch.T-SWING-dt*.5){const sc=toScreen(ballAt(pitch.T));doSwing({x:sc.x,y:sc.y,h:sc.h})}   // test hook
   if(pitch.t>=0){if(!pitch.thrown){pitch.thrown=true;ball.visible=true;SND.tone(160,.06,.15)}
    if(!hit){ball.position.copy(ballAt(Math.min(pitch.t,pitch.T+.25)));ball.rotation.x+=dt*40}
    if(swing&&!swing.done&&pitch.t>=swing.at){swing.done=true;contact()}
    if(!hit&&pitch.t>pitch.T+.3&&!res){
     if(swing){streak=0;gold=false;result('k','STRIKE','Swing and a miss')}
     else if(!pitch.inZ&&takes<3){takes++;result('ball','BALL','Good eye: you get that pitch back')}
     else{streak=0;result('k','STRIKE','Looking. Swing at strikes')}
     phase='res'}}}
  if(hit){for(let k=0;k<6;k++)stepFly(hit,dt/6);hit.t+=dt;ball.position.copy(hit.p);
   trailAdd(hit.p);
   // the broadcast camera: up and behind home, following the ball out
   if(hit.t>.15){camera.position.lerp(new THREE.Vector3(hit.p.x*.15,lerp(1.72,10,clamp(hit.t,0,1)),lerp(4.1,13.5,clamp(hit.t,0,1))),dt*2.5);camera.lookAt(hit.p.x*.8,Math.max(2,hit.p.y*.8),Math.min(-10,hit.p.z*.85))}
   if(!res&&(hit.hr||hit.landed||hit.wall&&hit.t>1||hit.t>7)){phase='res';
    const phi=Math.atan2(hit.p.x,-hit.p.z)*180/Math.PI,stat=`${hit.ft} ft · ${hit.ev} mph · ${hit.la}°`;
    if(hit.hr){hrs++;streak++;S.combo(streak,streak>=3?2:1);S.haptic([30,30,80]);const v=Math.min(13,7+Math.max(0,Math.floor((hit.ft-350)/20)))*(gold?2:1);pts+=v;longest=Math.max(longest,hit.ft);SND.cheer(1.3);SND.horn();fans.cheer(1);S.confetti(hit.p.clone(),120);
     result('hr',hit.ft>=450?'MOONSHOT!':gold?'GOLDEN HOMER!':'GONE!',`${stat} · +${v}`);gold=streak>=3&&!gold;if(gold)setTimeout(()=>S.call('GOLDEN BALL','gold','Next homer counts double'),1300)}
    else{streak=0;gold=false;SND.groan();
     if(Math.abs(hit.phi)>45||Math.abs(phi)>45)result('foul','FOUL BALL',stat);
     else if(hit.la<10)result('out','GROUNDER',`${hit.ev} mph · ${hit.la}°. Tap a touch lower on the ball`);
     else if(hit.la>48)result('out','POP UP',`${hit.la}°. Tap a touch higher on the ball`);
     else if(hit.wall)result('out','OFF THE WALL',`${stat}. Inches short`);
     else{const need=Math.round(fence(clamp(hit.phi,-45,45))/FT),short_=Math.max(0,need-hit.ft);
      result('out',hit.ev<88?'WEAK CONTACT':'CAUGHT AT THE TRACK',`Fair, but ${short_} ft short of the ${need} ft wall · ${hit.ev} mph · ${hit.la}°${hit.ev<103?'. Square it up: time it better':''}`)}}}}
  if(res&&t-resT>(res==='hr'?2.6:res==='ball'?1.1:1.6)){const was=res;res=null;if(was==='ball'){phase='wait';waitT=t;ball.visible=false;pitch=null;swing=null;pitcher.move('pitch',{at:-1.3,rate:0,hold:true,fade:.5});return}if(S.again(was!=='hr'))n--;nextPitch()}};
 const finish=()=>{phase='done';setTimeout(()=>{const sc=Math.min(100,pts);S.stop();done(S.pay(LV,sc),`${hrs} home run${hrs===1?'':'s'}${longest?`, longest ${longest} ft`:''}.`+S.record('hr',LV,sc))},900)};
 bug();LV=await S.intro({id:'hr',sport:'Baseball',title:'Home Run Derby',how:['Ten pitches. Tap ON the ball right as it reaches the plate.','Early pulls it, late pushes it the other way. Tap under the ball to lift it, over it to drive it.','Take a ball outside the zone and you get the pitch back. Three homers in a row earns a golden ball worth double.'],keys:[['Space','swing'],['← → ↑ ↓','move the bat marker to where the ball is going']]});D=lvD(LV);phase='wait';waitT=S.t;
 return {stop:()=>S.stop()}}
