// Keeper Reflex (soccer, 3D): you're in goal. Twelve shots from strikers who disguise them. Watch the striker's run and the ball
// off his foot, then tap where it's going (or swipe there to dive) before it crosses the line: your gloves go to the spot you
// touch. Get there in time and close enough and it's saved. Shots get faster, curl more and come with stutter-step fakes.
import {THREE,stage,lvD,player,setPose,crowd,canvasTex,noise,SND,clamp,lerp,rand} from './core.js';
const GW=7.32,GH=2.44,BR=.11;
export async function start(el,done,hud){
 const S=await stage(el,{bg:'#050a18',bloom:.3,exposure:.82,fov:54,hfov:58,envI:.12});const {scene,camera}=S;scene.fog=new THREE.Fog('#050a18',40,120);
 const pitchT=canvasTex(1024,1024,(c,w,h)=>{for(let i=0;i<16;i++){c.fillStyle=i%2?'#2f7d3a':'#358a41';c.fillRect(0,i*h/16,w,h/16)}noise(c,w,h,.08,60000,'10,40,10');const s=w/50;c.strokeStyle='rgba(255,255,255,.8)';c.lineWidth=s*.12;
  c.strokeRect(w/2-20.16*s,h-16.5*s,40.32*s,16.5*s);c.strokeRect(w/2-9.16*s,h-5.5*s,18.32*s,5.5*s);c.beginPath();c.moveTo(0,h-1);c.lineTo(w,h-1);c.stroke();c.fillStyle='#fff';c.beginPath();c.arc(w/2,h-11*s,s*.12,0,7);c.fill()},{});
 const f=new THREE.Mesh(new THREE.PlaneGeometry(50,50),new THREE.MeshStandardMaterial({map:pitchT,roughness:.92,color:'#cfd8cf'}));f.rotation.x=-Math.PI/2;f.position.set(0,0,-25);f.rotation.z=Math.PI;f.receiveShadow=true;scene.add(f);
 scene.add(new THREE.HemisphereLight('#a5c8ff','#173312',.45));const key=new THREE.DirectionalLight('#fff8e6',1.6);key.position.set(10,25,-15);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-15,right:15,top:5,bottom:-30,far:80});scene.add(key);
 const tier=new THREE.MeshStandardMaterial({color:'#0f172a',roughness:.9});const rows=[];for(let r=0;r<14;r++){const y=2.2+r*1.05,z=-40-r*1.25;const a=new THREE.Mesh(new THREE.BoxGeometry(80,1.05,1.25),tier);a.position.set(0,y-.5,z);scene.add(a);rows.push({n:100,at:t=>new THREE.Vector3(lerp(-38,38,t),y,z),face:Math.PI})}
 const fans=crowd(scene,rows,{dim:.13});const lampM=new THREE.MeshBasicMaterial({color:'#fffdf2'});for(let i=-10;i<=10;i++){const l=new THREE.Mesh(new THREE.BoxGeometry(1.6,.25,.5),lampM);l.position.set(i*4,19,-40);scene.add(l)}
 // the goal you're standing in (seen from inside): posts and the bar framing the view
 const postM=new THREE.MeshStandardMaterial({color:'#f8fafc',roughness:.25});const pL=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,GH,16),postM);pL.position.set(-GW/2,GH/2,0);const pR=pL.clone();pR.position.x=GW/2;const bar=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,GW,16),postM);bar.rotation.z=Math.PI/2;bar.position.set(0,GH,0);[pL,pR,bar].forEach(m=>scene.add(m));
 // your gloves, in front of the camera
 const gm=new THREE.MeshPhysicalMaterial({color:'#a3e635',roughness:.5,clearcoat:.3}),palm=new THREE.MeshStandardMaterial({color:'#111827',roughness:.7});
 const gloves=[-1,1].map(s=>{const g=new THREE.Group();const b=new THREE.Mesh(new THREE.BoxGeometry(.16,.2,.06),gm);g.add(b);const p=new THREE.Mesh(new THREE.BoxGeometry(.15,.19,.01),palm);p.position.z=-.035;g.add(p);for(let k=0;k<4;k++){const fi=new THREE.Mesh(new THREE.CapsuleGeometry(.018,.07,4,8),gm);fi.position.set(-.05+k*.034,.14,0);g.add(fi)}
  const th=new THREE.Mesh(new THREE.CapsuleGeometry(.02,.06,4,8),gm);th.position.set(s*-.1,.02,0);th.rotation.z=s*.8;g.add(th);scene.add(g);return {g,s}});
 const ballT=canvasTex(512,256,(c,w,h)=>{c.fillStyle='#f8fafc';c.fillRect(0,0,w,h);noise(c,w,h,.06,9000);c.fillStyle='#0f172a';for(let k=0;k<9;k++){const x=(k%5)*w/5+((k/5|0)?w/10:0),y=(k/5|0)?h*.68:h*.32;c.beginPath();for(let a=0;a<5;a++){const t=a/5*Math.PI*2-Math.PI/2;c.lineTo(x+Math.cos(t)*30,y+Math.sin(t)*30)}c.fill()}});
 const ball=new THREE.Mesh(new THREE.SphereGeometry(BR,32,22),new THREE.MeshPhysicalMaterial({map:ballT,roughness:.55,clearcoat:.3,color:'#d4d4d8'}));ball.castShadow=true;scene.add(ball);
 const striker=await player('soccer','#dc2626','#f8fafc',9);scene.add(striker.obj);striker.play('idle');
 camera.position.set(0,1.45,.6);camera.lookAt(0,1.1,-12);
 const LV=await S.intro({id:'gk',sport:'Soccer',title:'Keeper Reflex',how:['You are in goal for twelve shots. Tap where the ball is going before it crosses the line: your gloves go where you touch.','Read the run-up: strikers usually open up to the side they shoot, so a run from the left tends to go right. At higher levels they disguise it, and some stutter-step to fake you.','Every save shows your reaction time. Shots get faster and curl more as you go.']}),D=lvD(LV);
 let n=0,saves=0,phase='intro',sh=null,res=null,resT=0,dive=null,streak=0;
 const tick=()=>{hud(`Shot ${Math.min(n+1,12)}/12 · ${saves} saves`);S.bug(`SHOT ${Math.min(n+1,12)} OF 12`,`${saves} SAVE${saves===1?'':'S'}`)};
 const ray=new THREE.Raycaster(),plane=new THREE.Plane(new THREE.Vector3(0,0,1),0),hv=new THREE.Vector3();
 const onGoal=p=>{ray.setFromCamera(new THREE.Vector2(p.x/p.w*2-1,-(p.y/p.h)*2+1),camera);return ray.ray.intersectPlane(plane,hv)?hv.clone():null};
 const setup=()=>{const lvl=n/11;const dist=rand(10,15),ang=rand(-.45,.45);const sx=Math.sin(ang)*dist,sz=-Math.cos(ang)*dist;
  const tx=rand(-GW/2+.35,GW/2-.35),ty=rand(.2,GH-.3);const mph=lerp(55,78,lvl)+D*10;const T=Math.hypot(tx-sx,ty,sz)/(mph*.44704);
  sh={sx,sz,tx,ty,T,t:-1.1-rand(0,.6),curl:(Math.random()<.4+D*.4?rand(-1,1):0)*(.8+D),fake:Math.random()<.15+D*.35,kicked:false};
  // the tell: strikers usually open their body to the side they're shooting, so the run-up comes from the OTHER side. At low
  // levels it's an honest tell most of the time; at high levels they disguise it more often (and some fake with a stutter).
  const honest=Math.random()<.85-D*.35,from=(honest?-1:1)*Math.sign(tx||1);sh.from=from;
  ball.position.set(sx,BR,sz);striker.obj.position.set(sx+from*1.9,0,sz+2.4);striker.obj.lookAt(sx*0,0,0);striker.play('idle');setPose(striker,{},0,true);
  dive=null;res=null;phase='run';tick();S.tip(n===0?'Watch the run-up, then tap where the ball is going':n===1&&D<.5?'Run-up from the left? It usually goes right':'')};
 const reach=()=>(.95-D*.2);                     // how close your gloves must be to the ball
 const glovesTo=(x,y,dur)=>{dive={x:clamp(x,-GW/2,GW/2),y:clamp(y,.05,GH),t:0,dur}};
 const act=p=>{if(phase!=='run'||dive||!sh)return;const g=onGoal(p);sh.tapAt=sh.t;if(!g)return;const travel=Math.hypot(g.x,(g.y-1.1)*.7);glovesTo(g.x,g.y,clamp(.12+travel*.075,.12,.42));SND.tone(220,.05,.08)};
 S.onDown=act;
 S.onFrame=(dt,t)=>{fans.update(t,dt);striker.update(dt);
  if(window.__bfs3dAuto&&phase==='run'&&sh&&sh.kicked&&!dive&&sh.t>sh.T*.3){act({x:0,y:0,w:1,h:1});dive={x:sh.tx,y:sh.ty,t:0,dur:.25}}   // test hook
  if(phase==='run'&&sh){sh.t+=dt;
   if(!sh.kicked){const k=clamp((sh.t+1.1)/1.1,0,1);if(sh.t>-1.1&&k<.7)striker.play('run',.15);striker.obj.lookAt(sh.sx,0,sh.sz);const fakeHold=sh.fake&&k>.6&&sh.t<-.05&&!sh.faked;if(fakeHold){sh.faked=true;sh.t-=.45;setPose(striker,'kickBack',.6)}
    striker.obj.position.lerp(new THREE.Vector3(sh.sx+sh.from*.4,0,sh.sz+.45),dt*2.5);if(k>.7)setPose(striker,'kickBack',1);if(sh.t>=0){sh.kicked=true;setPose(striker,'kickThrough',1);striker.stopAnim();SND.kick()}}
   else{const u=clamp(sh.t/sh.T,0,1);const x=lerp(sh.sx,sh.tx,u)+sh.curl*Math.sin(u*Math.PI)*1.2,y=BR+(sh.ty-BR)*u+Math.sin(u*Math.PI)*.4,z=lerp(sh.sz,0,u);ball.position.set(x,y,z);ball.rotation.x+=dt*25;
    if(u>=1&&!res){resT=t;const gx=dive?dive.x:0,gy=dive?dive.y:1.1,ok=dive&&dive.t>=dive.dur*.85&&Math.hypot(gx-sh.tx,(gy-sh.ty)*.85)<reach();
     const rt=sh.tapAt!=null?sh.tapAt:null;
     if(ok)S.grade(rt!=null&&rt<sh.T*.35?'LIGHTNING REFLEXES':rt!=null&&rt<0?'READ IT EARLY':'GREAT HANDS','perfect',rt!=null?(rt<0?'You moved before the kick':`Reacted in ${Math.round(rt*1000)} ms`):'');
     else if(dive)S.grade(dive.t<dive.dur*.85?'A SPLIT SECOND LATE':'WRONG SIDE','bad',rt!=null&&rt>=0?`Reacted in ${Math.round(rt*1000)} ms · ${Math.round(sh.T*1000)} ms to react`:'Watch the run-up');
     if(ok){res='save';saves++;streak++;S.combo(streak,streak>=3?2:1);S.haptic([25,25,50]);SND.thud();SND.cheer(.7);fans.cheer(.5);S.call(Math.abs(sh.tx)>2.6&&sh.ty>1.7?'WORLD-CLASS SAVE!':streak>=3?'A WALL!':'SAVED!','good',streak>=3?`${streak} in a row`:'');S.shake(.05)}
     else{res='goal';streak=0;S.combo(0);S.haptic(70);SND.groan();S.call('GOAL','bad',!dive?'You didn\'t move':dive.t<dive.dur*.85?'Too late':'Wrong spot');}
     phase='res';tick()}}}
  // a save is parried wide: the ball comes off the gloves and away around the post (it never flies through you or the gloves)
  if(res==='save'){if(!sh.bv)sh.bv=new THREE.Vector3(Math.sign(ball.position.x-(dive?dive.x:0)||ball.position.x||1)*rand(2,4),rand(1.5,3.5),-rand(1.5,3));sh.bv.y-=9.8*dt;ball.position.addScaledVector(sh.bv,dt);
   if(ball.position.y<BR){ball.position.y=BR;sh.bv.y=Math.abs(sh.bv.y)*.4;sh.bv.x*=.7;sh.bv.z*=.7}ball.rotation.z+=dt*12}if(res==='goal')ball.position.z=Math.max(ball.position.z-dt*5,-1.6);
  // the gloves: resting in front of you, then reaching to the spot (seen in perspective from the goal line)
  const tgt=dive?new THREE.Vector3(dive.x,dive.y,-.25):new THREE.Vector3(0,1.05,.05);if(dive)dive.t+=dt;
  gloves.forEach(({g,s})=>{const k=dive?clamp(dive.t/dive.dur,0,1):1;const want=tgt.clone().add(new THREE.Vector3(s*.13,0,0));g.position.lerp(want,dive?Math.min(1,k*1.6):dt*6);g.rotation.set(0,0,s*-.15)});
  camera.position.x=lerp(camera.position.x,dive?dive.x*.25:0,dt*4);camera.lookAt(camera.position.x*.5,1.1,-12);
  if(phase==='res'&&t-resT>1.6){n++;if(n>=12){finish();return}setup()}};
 setTimeout(()=>setup(),900);
 const finish=()=>{phase='done';setTimeout(()=>{const sc=Math.min(100,Math.round(saves*100/12));S.stop();done(sc,`${saves} saves from 12 shots in Keeper Reflex.`+S.record('gk',LV,sc))},800)};
 return {stop:()=>S.stop()}}
