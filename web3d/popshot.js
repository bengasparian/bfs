// Arcade Hoops (3D, Pop-A-Shot style): 45 seconds at an arcade machine, as many baskets as you can. Swipe up: how far you swipe
// sets the power, the angle aims it, and a short guide shows the start of the flight. Two points a basket; in the last 15 seconds
// the rim slides side to side and every basket is worth three. Balls roll back down the ramp to you.
import {THREE,stage,lvD,crowd,canvasTex,noise,SND,clamp,lerp,rand} from './core.js';
const G=9.81,RIM_R=.2,BALL_R=.11,RIM_Y=2.5,RIM_Z=-2.6,BOARD_Z=-2.95,TIME=45;
export async function start(el,done,hud){
 const S=await stage(el,{bg:'#07040f',bloom:.6,exposure:.85,fov:50,hfov:40,envI:.25});const {scene,camera}=S;
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(40,40),new THREE.MeshStandardMaterial({map:canvasTex(512,512,(c,w,h)=>{for(let i=0;i<8;i++)for(let j=0;j<8;j++){c.fillStyle=(i+j)%2?'#111827':'#1f2937';c.fillRect(i*64,j*64,64,64)}noise(c,w,h,.1,8000)},{repeat:[10,10]}),roughness:.3,metalness:.1}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
 scene.add(new THREE.HemisphereLight('#c4b5fd','#1a1026',.4));
 const key=new THREE.SpotLight('#fff4e0',40,20,.6,.5,1.2);key.position.set(0,6,1.5);key.target.position.set(0,1,-2);key.castShadow=true;scene.add(key,key.target);
 // the arcade: other machines glowing in the dark, neon strips, a few people watching
 const neon=(col,w,h,x,y,z)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,.05),new THREE.MeshBasicMaterial({color:col}));m.position.set(x,y,z);scene.add(m);return m};
 for(const [x,col] of [[-4.2,'#ff4fd8'],[-2.6,'#22d3ee'],[2.6,'#facc15'],[4.2,'#a855f7']]){const cab=new THREE.Mesh(new THREE.BoxGeometry(1.2,2.6,1.4),new THREE.MeshStandardMaterial({color:'#0f0a1e',roughness:.4,metalness:.3}));cab.position.set(x,1.3,-3.2);scene.add(cab);
  neon(col,1.0,.6,x,2.05,-2.49).material.color.multiplyScalar(1.3);const sc=new THREE.PointLight(col,4,4);sc.position.set(x,2,-2.2);scene.add(sc)}
 for(let i=-6;i<=6;i+=3)neon(['#ff4fd8','#22d3ee'][(i/3+2)%2|0],2.4,.06,i,4.2,-5);
 const fans=crowd(scene,[{n:14,at:t=>new THREE.Vector3(lerp(-5,5,t),0,2.8),face:Math.PI}],{dim:.35});
 // the machine: the cage, the backboard with its lights, the rim, the net, the ramp
 const cabM=new THREE.MeshStandardMaterial({color:'#1e1b4b',roughness:.45,metalness:.4});const side=(x)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(.06,2.6,3.2),cabM);m.position.set(x,1.3,-1.4);scene.add(m)};side(-.95);side(.95);
 const cage=new THREE.Mesh(new THREE.PlaneGeometry(1.9,2.6,10,14),new THREE.MeshBasicMaterial({color:'#64748b',wireframe:true,transparent:true,opacity:.35}));cage.position.set(0,2.6,-1.4);cage.rotation.x=-Math.PI/2;scene.add(cage);
 const boardT=canvasTex(512,320,(c,w,h)=>{const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#1e1b4b');g.addColorStop(1,'#0b0820');c.fillStyle=g;c.fillRect(0,0,w,h);c.strokeStyle='#ff4fd8';c.lineWidth=10;c.strokeRect(14,14,w-28,h-28);c.strokeStyle='#ffffff';c.lineWidth=8;c.strokeRect(w*.35,h*.42,w*.3,h*.32);
  c.fillStyle='#22d3ee';c.font='italic 900 64px "Barlow Condensed",Impact,sans-serif';c.textAlign='center';c.fillText('BFS ARCADE',w/2,90)});
 const board=new THREE.Mesh(new THREE.BoxGeometry(1.4,.9,.05),new THREE.MeshStandardMaterial({map:boardT,emissive:'#ffffff',emissiveMap:boardT,emissiveIntensity:.6}));board.position.set(0,RIM_Y+.38,BOARD_Z);scene.add(board);
 const clockT=canvasTex(256,96,()=>{});const clock=new THREE.Mesh(new THREE.PlaneGeometry(.9,.34),new THREE.MeshBasicMaterial({map:clockT,toneMapped:false}));clock.position.set(0,RIM_Y+1.12,BOARD_Z+.02);scene.add(clock);
 const drawClock=(s,sc)=>{const c=clockT.image.getContext('2d');c.fillStyle='#000';c.fillRect(0,0,256,96);c.font='900 64px "Courier New",monospace';c.textBaseline='middle';c.fillStyle='#f87171';c.fillText(String(Math.max(0,Math.ceil(s))).padStart(2,'0'),12,50);c.fillStyle='#facc15';c.textAlign='right';c.fillText(String(sc).padStart(3,'0'),246,50);c.textAlign='left';clockT.needsUpdate=true};
 const rimM=new THREE.MeshStandardMaterial({color:'#f97316',metalness:.6,roughness:.3,emissive:'#7c2d12',emissiveIntensity:.5});const rimG=new THREE.Group();const rim=new THREE.Mesh(new THREE.TorusGeometry(RIM_R,.012,10,40),rimM);rim.rotation.x=Math.PI/2;rimG.add(rim);
 const np=[];for(let i=0;i<12;i++){const a=i/12*Math.PI*2,b=(i+.5)/12*Math.PI*2;np.push(new THREE.Vector3(Math.cos(a)*RIM_R,0,Math.sin(a)*RIM_R),new THREE.Vector3(Math.cos(b)*RIM_R*.6,-.32,Math.sin(b)*RIM_R*.6))}rimG.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(np),new THREE.LineBasicMaterial({color:'#f8fafc'})));
 rimG.position.set(0,RIM_Y,RIM_Z);scene.add(rimG);
 const ramp=new THREE.Mesh(new THREE.BoxGeometry(1.8,.04,3),new THREE.MeshStandardMaterial({color:'#312e81',roughness:.5}));ramp.position.set(0,.85,-1.2);ramp.rotation.x=-.12;scene.add(ramp);
 const bt=canvasTex(512,256,(c,w,h)=>{c.fillStyle='#e0601f';c.fillRect(0,0,w,h);noise(c,w,h,.25,20000,'60,20,0');c.strokeStyle='#111';c.lineWidth=5;c.beginPath();c.moveTo(0,h/2);c.lineTo(w,h/2);c.moveTo(w/4,0);c.lineTo(w/4,h);c.moveTo(3*w/4,0);c.lineTo(3*w/4,h);c.stroke()});
 const bm=new THREE.MeshPhysicalMaterial({map:bt,roughness:.7,clearcoat:.2});const balls=[];for(let i=0;i<4;i++){const m=new THREE.Mesh(new THREE.SphereGeometry(BALL_R,32,22),bm);m.castShadow=true;scene.add(m);balls.push({m,p:new THREE.Vector3(rand(-.6,.6),.95,.2+i*.05),v:new THREE.Vector3(),st:'rack',touched:false,made:false,py:0})}
 const GN=16,gP=new Float32Array(GN*3),guide=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(gP,3)),new THREE.PointsMaterial({color:'#ffffff',size:.04,transparent:true,opacity:.8}));guide.visible=false;guide.frustumCulled=false;scene.add(guide);
 camera.position.set(0,1.75,1.3);camera.lookAt(0,RIM_Y-.3,RIM_Z);
 const LV=await S.intro({id:'ps',sport:'Arcade',title:'Arcade Hoops',how:['45 seconds. Swipe up to shoot: a longer swipe shoots harder, the angle of your swipe aims it.','A short guide shows the start of each shot. Two points a basket.','Five in a row and every basket is worth a bonus point. In the last 15 seconds the rim slides side to side and every basket is worth three.']}),D=lvD(LV);
 let left=TIME,score=0,makes=0,shots=0,phase='play',sw=null,rimX=0;drawClock(left,0);
 const tick=()=>{hud(`${Math.ceil(left)}s · ${score} pts`);S.bug(left<=15?'BONUS TIME · 3 PTS':'ARCADE HOOPS',`${makes}/${shots}`)};tick();S.tip('Swipe up to shoot');
 const launchOf=(len,ang)=>{const from=new THREE.Vector3(0,1.25,.55);const tgt=new THREE.Vector3(0,RIM_Y,RIM_Z);/* the power scale comes from the distance; aiming is all yours */const R=Math.hypot(tgt.x-from.x,tgt.z-from.z),H=RIM_Y-from.y,th=58*Math.PI/180;
  const vNeed=Math.sqrt(G*R*R/(2*Math.cos(th)**2*(R*Math.tan(th)-H)));const v=vNeed*(.72+len*.56);const dir=Math.PI-ang;/* PI: straight at the machine; a swipe to the right aims right */
  return {p:from,v:new THREE.Vector3(Math.sin(dir)*Math.cos(th)*v,Math.sin(th)*v,Math.cos(dir)*Math.cos(th)*v)}};
 // calm on a phone: power uses over half the screen, and the angle of the swipe turns the shot only a little
 const lenOf=(a,p)=>clamp((a.y-p.y)/(p.h*.55),0,1),angOf=(a,p)=>clamp(Math.atan2(p.x-a.x,Math.max(10,a.y-p.y))*.28,-.25,.25);
 S.onDown=p=>{if(phase==='play')sw=p};
 S.onMove=p=>{if(!sw)return;const L=launchOf(lenOf(sw,p),angOf(sw,p)),q=L.p.clone(),v=L.v.clone();const n=Math.round(GN*(1-D*.6));for(let k=0;k<GN;k++){for(let s=0;s<3;s++){v.y-=G*.012;q.addScaledVector(v,.012)}gP.set([q.x,q.y,q.z],k*3)}guide.geometry.setDrawRange(0,n);guide.geometry.attributes.position.needsUpdate=true;guide.visible=sw.y-p.y>20};
 S.onUp=p=>{if(!sw)return;const a=sw;sw=null;guide.visible=false;if(a.y-p.y<25||phase!=='play')return;shoot(lenOf(a,p),angOf(a,p))};
 let run_=0;
 const shoot=(len,ang)=>{const b=balls.find(b=>b.st==='rack');if(!b)return;const L=launchOf(len,ang);b.p.copy(L.p);b.v.copy(L.v);b.st='fly';b.touched=false;b.made=false;b.py=b.p.y;shots++;SND.tone(300,.05,.08);tick()};
 const rimPts=[];for(let i=0;i<28;i++){const a=i/28*Math.PI*2;rimPts.push(new THREE.Vector3(Math.cos(a)*RIM_R,0,Math.sin(a)*RIM_R))}
 const step=(b,h)=>{b.v.y-=G*h;b.p.addScaledVector(b.v,h);const c=new THREE.Vector3(rimX,RIM_Y,RIM_Z);
  for(const r of rimPts){const rp=r.clone().add(c),d=b.p.clone().sub(rp),l=d.length();if(l<BALL_R+.012){const n=d.divideScalar(l||1),vn=b.v.dot(n);if(vn<0){b.v.addScaledVector(n,-1.5*vn);b.v.multiplyScalar(.8)}b.p.copy(rp).addScaledVector(n,BALL_R+.013);if(!b.touched)SND.rim();b.touched=true}}
  if(b.p.z-BALL_R<BOARD_Z&&b.v.z<0&&Math.abs(b.p.x)<.7&&b.p.y>RIM_Y-.1){b.p.z=BOARD_Z+BALL_R;b.v.z*=-.6;b.touched=true;SND.thud()}
  if(Math.abs(b.p.x)>.95-BALL_R){b.p.x=Math.sign(b.p.x)*(.95-BALL_R);b.v.x*=-.6}if(b.p.y>3.9){b.p.y=3.9;b.v.y*=-.4}
  if(!b.made&&b.py>RIM_Y&&b.p.y<=RIM_Y&&b.v.y<0&&Math.hypot(b.p.x-rimX,b.p.z-RIM_Z)<RIM_R-BALL_R*.5){b.made=true;makes++;run_=(run_||0)+1;const v=(left<=15?3:2)+(run_>=5?1:0);score+=v;SND.swish();S.combo(run_,run_>=5?'+1':1);S.haptic(!b.touched?[15,20,30]:12);S.pop('+'+v,new THREE.Vector3(rimX,RIM_Y+.3,RIM_Z),'good');if(!b.touched){S.call('SWISH','good',`+${v}`)}else S.call(`+${v}`,'good','');if(makes%5===0){fans.cheer(.6);SND.cheer(.5)}drawClock(left,score);tick()}
  b.py=b.p.y;
  // back down onto the ramp and roll to you
  if(b.p.y<.95&&b.p.z<1){b.st='roll';b.p.y=.95;if(!b.made){run_=0;S.combo(0)}}};
 S.onFrame=(dt,t)=>{fans.update(t,dt);
  if(window.__bfs3dAuto&&phase==='play'&&Math.random()<dt*2)shoot(.5,Math.atan2(rimX,3.15));   // test hook
  if(phase==='play'){left-=dt;if(left<=15)rimX=Math.sin((15-left)*(1.1+D*1.2))*(.35+D*.15);if(left<=0){phase='done';left=0;SND.horn();S.call('TIME!','gold',`${makes} baskets`);setTimeout(()=>{const sc=Math.min(100,Math.round(score*1.6));S.stop();done(sc,`${makes} of ${shots} in Arcade Hoops for ${score} on the machine.`+S.record('ps',LV,sc))},1500)}
   drawClock(left,score);if(Math.floor(left*4)!==Math.floor((left+dt)*4))tick()}
  rimG.position.x=rimX;
  for(const b of balls){if(b.st==='fly'){for(let k=0;k<6;k++)step(b,dt/6)}else if(b.st==='roll'){b.p.z+=dt*2.2;b.p.x*=1-dt;if(b.p.z>=.2){b.st='rack';b.p.z=.2+Math.random()*.1}}b.m.position.copy(b.p);b.m.rotation.x-=dt*8}};
 return {stop:()=>S.stop()}}
