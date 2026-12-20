// QB Target Throw (football, 3D): ten dropbacks. Three receivers run their routes (a go, a slant, an out) with defenders on
// them. Swipe toward the spot where you want the ball: where your swipe ends on the field is where it lands, and the speed of
// the swipe sets a bullet or a lob. Lead the receiver into open grass; throw it near a defender and it's picked off.
// Catches are worth more the deeper they are, and the pocket collapses if you hold it too long.
import {THREE,stage,lvD,player,setPose,crowd,canvasTex,noise,SND,clamp,lerp,rand} from './core.js';
const YD=.9144,G=9.81;
function turf(){return canvasTex(1024,2048,(c,w,h)=>{const s=w/48.8,X=m=>(m+24.4)*s,Z=m=>(m+5)*s;      // x -24.4..24.4, z -5 (behind the QB) .. 55
 for(let i=0;i<14;i++){c.fillStyle=i%2?'#2b6e34':'#31793a';c.fillRect(0,Z(i*4.572),w,4.572*s)}noise(c,w,h,.07,60000,'10,40,10');
 c.strokeStyle='rgba(255,255,255,.88)';for(let y=0;y<=60;y++){const z=Z(y*YD);c.lineWidth=y%5===0?s*.11:s*.08;if(y%5===0){c.beginPath();c.moveTo(0,z);c.lineTo(w,z);c.stroke()}else for(const x of [-24.1,-2.82,2.82,23.5]){c.beginPath();c.moveTo(X(x),z);c.lineTo(X(x+.6),z);c.stroke()}}
 c.strokeStyle='rgba(56,189,248,.9)';c.lineWidth=s*.12;c.beginPath();c.moveTo(0,Z(0));c.lineTo(w,Z(0));c.stroke()},{})}
const ROUTES=[{n:'go',x:-9,f:t=>[0,t*7.8]},{n:'slant',x:6,f:t=>t<.55?[0,t*7]:[-(t-.55)*6.2,3.85+(t-.55)*5.6]},{n:'out',x:13,f:t=>t<1.1?[0,t*7.2]:[(t-1.1)*6.5,7.9+(t-1.1)*.8]}];
export async function start(el,done,hud){
 const S=await stage(el,{bg:'#060b1a',bloom:.32,exposure:.82,fov:44,hfov:42,envI:.12});const {scene,camera}=S;scene.fog=new THREE.Fog('#060b1a',60,160);
 const f=new THREE.Mesh(new THREE.PlaneGeometry(48.8,60),new THREE.MeshStandardMaterial({map:turf(),roughness:.9,color:'#d3dbd3'}));f.rotation.x=-Math.PI/2;f.position.set(0,0,-25);f.rotation.z=Math.PI;f.receiveShadow=true;scene.add(f);
 const out=new THREE.Mesh(new THREE.PlaneGeometry(400,400),new THREE.MeshStandardMaterial({color:'#1d4d27'}));out.rotation.x=-Math.PI/2;out.position.y=-.02;scene.add(out);
 scene.add(new THREE.HemisphereLight('#a7c0ff','#14250f',.45));const key=new THREE.DirectionalLight('#fff6e4',1.7);key.position.set(-12,30,10);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-25,right:25,top:10,bottom:-60,far:120});scene.add(key);
 const tier=new THREE.MeshStandardMaterial({color:'#0c1222',roughness:.9});const rows=[];for(let r=0;r<12;r++){const y=1.8+r*.95;for(const sx of [-1,1]){const b=new THREE.Mesh(new THREE.BoxGeometry(1.3,.95,90),tier);b.position.set(sx*(30+r*1.3),y-.47,-30);scene.add(b);rows.push({n:80,face:-sx*Math.PI/2,at:t=>new THREE.Vector3(sx*(30+r*1.3),y,lerp(10,-70,t))})}
  const e=new THREE.Mesh(new THREE.BoxGeometry(70,.95,1.3),tier);e.position.set(0,y-.47,-62-r*1.3);scene.add(e);rows.push({n:80,at:t=>new THREE.Vector3(lerp(-34,34,t),y,-62-r*1.3)})}
 const fans=crowd(scene,rows,{dim:.13});
 const lampM=new THREE.MeshBasicMaterial({color:'#fffdf0'});for(const sx of [-1,1])for(let i=0;i<10;i++){const l=new THREE.Mesh(new THREE.BoxGeometry(.5,.3,2.6),lampM);l.position.set(sx*46,19.6,8-i*9);scene.add(l)}
 // the ball and the spot it will land (shown while you swipe)
 const bg=new THREE.SphereGeometry(.09,24,16);bg.scale(1,1,1.6);const ball=new THREE.Mesh(bg,new THREE.MeshStandardMaterial({color:'#6b2f12',roughness:.55}));ball.castShadow=true;scene.add(ball);
 const mark=new THREE.Mesh(new THREE.RingGeometry(.7,1.05,40),new THREE.MeshBasicMaterial({color:'#4ade80',transparent:true,opacity:.95,depthWrite:false}));mark.rotation.x=-Math.PI/2;mark.position.y=.03;mark.visible=false;mark.renderOrder=9;mark.material.depthTest=false;scene.add(mark);
 const TR=60,trP=new Float32Array(TR*3),trail=new THREE.Line(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(trP,3)),new THREE.LineBasicMaterial({color:'#fde68a',transparent:true,opacity:.7,blending:THREE.AdditiveBlending}));trail.frustumCulled=false;scene.add(trail);let trN=0;
 const qb=await player('football','#1e3a8a','#facc15',12,'BFS');scene.add(qb.obj);qb.play('idle');
 const R=[],Dd=[];for(let i=0;i<3;i++){const r=await player('football','#1e3a8a','#facc15',[11,81,17][i]);scene.add(r.obj);r.play('run');R.push(r);const d=await player('football','#b91c1c','#f8fafc',[24,21,31][i]);scene.add(d.obj);d.play('run');Dd.push(d)}
 const rush=[];for(let i=0;i<3;i++){const a=await player('football','#b91c1c','#f8fafc',[90,94,97][i]);scene.add(a.obj);a.play('idle');rush.push(a)}
 const LV=await S.intro({id:'qb',sport:'Football',title:'QB Target Throw',how:['Ten dropbacks. Three receivers run a go, a slant and an out, each with a defender on him.','Touch and drag to move the ring to where the ball should land (drag up to go deeper). It turns green when your man will be there and his defender won\'t; at the lower levels a blue marker shows where he\'ll be. Let go to throw.','Watch the POCKET bar: when it runs out, you get sacked. Throw near a defender and it gets picked off. Hit your man in stride for a DIME.']}),D=lvD(LV);
 let n=0,pts=0,catches=0,picks=0,phase='intro',t0=0,throwB=null,res=null,resT=0,sw=null,longest=0;
 const tick=()=>{hud(`Throw ${Math.min(n+1,10)}/10 · ${pts} pts`);S.bug(`DROPBACK ${Math.min(n+1,10)} OF 10`,`${catches} CATCH${catches===1?'':'ES'}`)};
 const ray=new THREE.Raycaster(),gp=new THREE.Plane(new THREE.Vector3(0,1,0),0),hv=new THREE.Vector3();
 const onField=p=>{ray.setFromCamera(new THREE.Vector2(p.x/p.w*2-1,-(p.y/p.h)*2+1),camera);return ray.ray.intersectPlane(gp,hv)?hv.clone():null};
 // where receiver i is at time t after the snap (routes speed up at higher levels); his defender trails by a step, closer at higher levels
 const rPos=(i,t)=>{const r=ROUTES[i],k=1+D*.15,[dx,dz]=r.f(Math.max(0,t)*k);return new THREE.Vector3(r.x+dx,0,-1-dz*YD/.9144)};
 const dPos=(i,t)=>{const a=rPos(i,t-(.42-D*.22)),side=i===1?-1:1;return a.add(new THREE.Vector3(side*(.9-D*.4),0,-.6))};
 const setup=()=>{phase='pre';throwB=null;res=null;trN=0;trail.visible=false;mark.visible=false;qb.obj.position.set(0,0,3.2);qb.obj.rotation.y=Math.PI;setPose(qb,{},0,true);qb.play('idle');
  R.forEach((r,i)=>{r.obj.position.copy(rPos(i,0));r.obj.rotation.y=Math.PI});Dd.forEach((d,i)=>{d.obj.position.copy(dPos(i,0));d.obj.rotation.y=0});rush.forEach((a,i)=>{a.obj.position.set((i-1)*1.6,0,-.2);a.obj.rotation.y=0;setPose(a,'keeperReady',.9,true)});
  ball.position.set(0,1.5,2.95);camera.position.set(0,3.6,9.5);camera.lookAt(0,1,-14);tick();setTimeout(()=>{if(phase==='pre'){phase='live';t0=S.t;SND.whistle();S.tip(n===0?'Drag the ring ahead of a receiver until it turns green, then let go':'')}},700)};
 const pocket=document.createElement('div');pocket.className='a3pocket';pocket.innerHTML='<i></i><span>POCKET</span>';S.ui.appendChild(pocket);
 setup();
 // controls (built for phones): touch anywhere and drag to move the landing ring (drag up to go deeper, sideways to move it
 // across), calmly; let go to throw there. The ring is green over open grass near a receiver, red near a defender.
 let ringP=new THREE.Vector3(0,.03,-14),ring0=null,streak=0;const n1m=x=>(Math.round(x*10)/10).toFixed(1);
 S.onDown=p=>{if(phase!=='live')return;sw=p;ring0=ringP.clone();mark.position.copy(ringP);mark.scale.setScalar(1+Math.abs(ringP.z)/25);mark.visible=true};
 S.onMove=p=>{if(!sw)return;ringP.set(clamp(ring0.x+(p.x-sw.x)/p.w*26,-22,22),.03,clamp(ring0.z-(sw.y-p.y)/p.h*48,-50,-4));mark.position.copy(ringP);mark.scale.setScalar(1+Math.abs(ringP.z)/25);
  // the lead read: where each receiver will be when a ball thrown to the ring would land. Green: he'll be there and his man won't.
  // At the lower levels a ghost marker shows that spot for the closest receiver, so you learn how far to lead him.
  const tt=S.t-t0,T=flightT(ringP);let best=null;R.forEach((r,i)=>{const q=rPos(i,tt+T),d=q.distanceTo(ringP);if(!best||d<best.d)best={i,d,q}});
  const dq=Math.min(...Dd.map((d,i)=>dPos(i,tt+T).distanceTo(ringP)));const ok=best.d<1.3&&dq>1.0;mark.material.color.set(ok?'#4ade80':best.d<3?'#facc15':'#f87171');
  ghost.visible=D<.5;ghost.position.set(best.q.x,.04,best.q.z)};
 const ghost=new THREE.Mesh(new THREE.RingGeometry(.35,.45,32),new THREE.MeshBasicMaterial({color:'#93c5fd',transparent:true,opacity:.7,depthTest:false}));ghost.rotation.x=-Math.PI/2;ghost.renderOrder=8;ghost.visible=false;scene.add(ghost);
 const flightT=g=>{const from=new THREE.Vector3(.25,2.0,3.0),dist=from.distanceTo(new THREE.Vector3(g.x,1.2,g.z));return clamp(dist/lerp(13,27,(.85-.35)/.85),.45,2.6)};
 S.onUp=p=>{if(!sw||phase!=='live'){sw=null;return}sw=null;mark.visible=false;ghost.visible=false;throwTo(ringP.clone(),.85)};
 const throwTo=(g,pw)=>{const from=new THREE.Vector3(.25,2.0,3.0),dist=from.distanceTo(new THREE.Vector3(g.x,1.2,g.z));const T=clamp(dist/lerp(13,27,(pw-.35)/.85),.45,2.6);
  const to=new THREE.Vector3(g.x,1.2,g.z),v=to.clone().sub(from).divideScalar(T);v.y+=.5*G*T;throwB={p:from.clone(),v,T,t:0,to,thrown:S.t-t0};phase='air';setPose(qb,'pitchThrow',1);qb.stopAnim();SND.kick();S.tip('')};
 S.onFrame=(dt,t)=>{fans.update(t,dt);qb.update(dt);R.forEach(r=>r.update(dt));Dd.forEach(d=>d.update(dt));rush.forEach(a=>a.update(dt));
  const tt=phase==='pre'?0:t-t0;
  if(window.__bfs3dAuto&&phase==='live'&&tt>1.4)throwTo(rPos(0,tt+1.2),.8);   // test hook
  if(phase==='live'||phase==='air'||phase==='res'){R.forEach((r,i)=>{const a=rPos(i,tt),b=rPos(i,tt+.05);r.obj.position.copy(a);r.obj.rotation.y=Math.atan2(b.x-a.x,b.z-a.z)});
   Dd.forEach((d,i)=>{const a=dPos(i,tt),b=dPos(i,tt+.05);d.obj.position.copy(a);d.obj.rotation.y=Math.atan2(b.x-a.x,b.z-a.z)});
   rush.forEach((a,i)=>{a.obj.position.z=Math.min(2.4,-.2+tt*(.9+D*.5));a.obj.position.x=(i-1)*lerp(1.6,.7,clamp(tt/3,0,1))})}
  pocket.style.opacity=phase==='live'?1:0;if(phase==='live'){const left=clamp(1-tt/(3.4-D*.9),0,1);pocket.firstChild.style.width=(left*100)+'%';pocket.firstChild.style.background=left>.5?'#4ade80':left>.25?'#facc15':'#f87171'}
  if(phase==='live'){qb.obj.position.z=lerp(3.2,4.6,clamp(tt/.8,0,1));ball.position.set(.25,1.5,qb.obj.position.z-.25);
   if(tt>3.4-D*.9){phase='res';res='sack';resT=t;SND.thud();SND.groan();S.call('SACKED','bad','Get it out quicker');S.shake(.1);setPose(qb,'kneel',1);tick()}}
  if(phase==='air'&&throwB){const b=throwB;b.t+=dt;b.p.copy(b.v.clone().multiplyScalar(b.t).add(new THREE.Vector3(.25,2.0,3.0)));b.p.y-=.5*G*b.t*b.t;ball.position.copy(b.p);ball.lookAt(b.p.clone().add(new THREE.Vector3(b.v.x,b.v.y-G*b.t,b.v.z)));
   if(trN<TR){trP.set([b.p.x,b.p.y,b.p.z],trN*3);trN++;trail.geometry.setDrawRange(0,trN);trail.geometry.attributes.position.needsUpdate=true;trail.visible=true}
   camera.position.lerp(new THREE.Vector3(b.p.x*.4,4+b.p.y*.3,b.p.z+11),dt*1.5);camera.lookAt(b.p.x*.7,1,b.p.z-6);
   if(b.t>=b.T){phase='res';resT=t;const near=R.map((r,i)=>[i,r.obj.position.distanceTo(new THREE.Vector3(b.to.x,0,b.to.z))]).sort((a,b)=>a[1]-b[1])[0];
    const dds=Dd.map(d=>d.obj.position.distanceTo(new THREE.Vector3(b.to.x,0,b.to.z))),dd=Math.min(...dds),di=dds.indexOf(dd);const yards=Math.round(Math.max(0,-b.to.z+1)/YD);
    if(dd<.95&&dd<near[1]){res='pick';picks++;b.holder=Dd[di];streak=0;S.combo(0);S.haptic(90);S.grade('BAD READ','bad','His man was right there');SND.groan();S.call('INTERCEPTED','bad','Throw away from the defender');tick()}
    else if(near[1]<1.35){res='catch';catches++;b.holder=R[near[0]];streak++;S.combo(streak,streak>=3?2:1);S.haptic([25,25,50]);S.grade(near[1]<.6?'DIME':'ON TARGET',near[1]<.6?'perfect':'good',near[1]<.6?'Hit him in stride':'Catchable ball');const v=6+Math.min(10,Math.floor(yards/4));pts+=v;longest=Math.max(longest,yards);SND.cheer(.8+Math.min(.6,yards/40));fans.cheer(.6+Math.min(.4,yards/40));setPose(R[near[0]],'celebrate',1);
     S.call(yards>=35?'TOUCHDOWN BOMB!':near[1]<.6?'RIGHT IN STRIDE':'CAUGHT!','good',`${yards} yards · +${v}`);if(yards>=35)S.confetti(b.p.clone(),140,['#facc15','#1e3a8a','#ffffff']);tick()}
    else{res='inc';b.loose=new THREE.Vector3(b.v.x,b.v.y-G*b.t,b.v.z).multiplyScalar(.6);streak=0;S.combo(0);S.grade(b.to.z<rPos(near[0],b.thrown+b.T).z?'OVERTHROWN':'UNDERTHROWN','bad',`Missed him by ${n1m(near[1])} m`);SND.groan();S.call('INCOMPLETE','bad',b.to.z<rPos(near[0],b.thrown+b.T).z?'Overthrown':'Underthrown');tick()}}}
  // after the throw: a caught (or picked) ball goes into the catcher's hands and stays there as he runs; an incomplete one falls to the turf and bounces
  if(phase==='res'&&throwB){const b=throwB;
   if(b.holder){const hp=new THREE.Vector3(),hq=new THREE.Vector3();b.holder.bones.RightHand.getWorldPosition(hp);b.holder.bones.LeftHand.getWorldPosition(hq);hp.lerp(hq,.5);ball.position.lerp(hp,1-Math.exp(-dt*22))}
   else if(b.loose){b.loose.y-=G*dt;ball.position.addScaledVector(b.loose,dt);if(ball.position.y<.12){ball.position.y=.12;b.loose.y=Math.abs(b.loose.y)*.45;b.loose.x*=.7;b.loose.z*=.7}}}
  if(phase==='res'&&t-resT>2){R.forEach(r=>setPose(r,{},0,true));n++;if(n>=10){finish();return}setup()}};
 const finish=()=>{phase='done';setTimeout(()=>{const sc=Math.min(100,pts);S.stop();done(sc,`${catches} of 10 completed${longest?`, long of ${longest} yards`:''}${picks?`, ${picks} picked off`:''}.`+S.record('qb',LV,sc))},900)};
 return {stop:()=>S.stop()}}
