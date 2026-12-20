// Flappy Dunk (3D): tap to bounce the ball up and drop it through each hoop from above. Clip the rim and it bounces off;
// miss a hoop completely, or hit the floor or the rafters, and the run is over. A clean swish is worth double, and three
// swishes in a row set the ball on fire. Hoops start moving at higher levels.
import {THREE,stage,lvD,crowd,canvasTex,noise,SND,clamp,lerp,rand} from './core.js';
const G=15,FLAP=5.6,SPD0=3.4,GAP=5.2,RIM=.46,BR=.17,TOP=7.4;
export async function start(el,done,hud){
 const S=await stage(el,{bg:'#05060f',bloom:.45,exposure:.85,fov:46,hfov:34,envI:.15});const {scene,camera}=S;scene.fog=new THREE.Fog('#05060f',16,46);
 const floorT=canvasTex(1024,256,(c,w,h)=>{for(let i=0;i<w;i+=16){const g=170+Math.random()*30;c.fillStyle=`rgb(${g+25},${g-25},${g-90})`;c.fillRect(i,0,16,h)}noise(c,w,h,.08,30000,'90,50,20');c.fillStyle='rgba(29,78,216,.8)';c.fillRect(0,h*.55,w,h*.45)},{repeat:[8,1]});
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(400,10),new THREE.MeshPhysicalMaterial({map:floorT,roughness:.35,clearcoat:.6}));floor.rotation.x=-Math.PI/2;floor.position.set(150,0,-1);floor.receiveShadow=true;scene.add(floor);
 scene.add(new THREE.HemisphereLight('#c7d2ff','#2a1a0c',.45));
 const key=new THREE.DirectionalLight('#fff4e0',1.6);key.position.set(4,12,8);key.castShadow=true;key.shadow.mapSize.set(1024,1024);Object.assign(key.shadow.camera,{left:-12,right:12,top:10,bottom:-2});scene.add(key);scene.add(key.target);
 // a long arena behind: stands with fans, lights and a scrolling ribbon board
 const rows=[];const tier=new THREE.MeshStandardMaterial({color:'#0d1322',roughness:.9});for(let r=0;r<8;r++){const y=.6+r*.8,z=-5-r*1.0;const b=new THREE.Mesh(new THREE.BoxGeometry(400,.8,1),tier);b.position.set(150,y-.4,z);scene.add(b);rows.push({n:520,at:t=>new THREE.Vector3(lerp(-40,340,t),y,z)})}
 const fans=crowd(scene,rows,{dim:.16});
 const lampM=new THREE.MeshBasicMaterial({color:'#fffdf2'});for(let i=-4;i<80;i++){const l=new THREE.Mesh(new THREE.BoxGeometry(1,.1,.5),lampM);l.position.set(i*4.5,TOP+1.4,-2);scene.add(l)}
 const ribT=canvasTex(2048,64,(c,w,h)=>{c.fillStyle='#030712';c.fillRect(0,0,w,h);const g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,'#22d3ee');g.addColorStop(.5,'#ff4fd8');g.addColorStop(1,'#22d3ee');c.fillStyle=g;c.font='italic 900 46px "Barlow Condensed",Impact,sans-serif';c.textBaseline='middle';c.fillText('BFS  ·  FLAPPY DUNK  ·  BFS  ·  FLAPPY DUNK  ·',0,h/2+2)});ribT.wrapS=THREE.RepeatWrapping;ribT.repeat.set(10,1);
 const rib=new THREE.Mesh(new THREE.BoxGeometry(400,.6,.1),new THREE.MeshBasicMaterial({map:ribT,toneMapped:false}));rib.position.set(150,.3,-4.4);scene.add(rib);
 // the ball
 const bt=canvasTex(512,256,(c,w,h)=>{c.fillStyle='#d9581f';c.fillRect(0,0,w,h);noise(c,w,h,.25,26000,'60,20,0');c.strokeStyle='#111';c.lineWidth=5;c.beginPath();c.moveTo(0,h/2);c.lineTo(w,h/2);c.moveTo(w/4,0);c.lineTo(w/4,h);c.moveTo(3*w/4,0);c.lineTo(3*w/4,h);c.stroke()});
 const ball=new THREE.Mesh(new THREE.SphereGeometry(BR,40,28),new THREE.MeshPhysicalMaterial({map:bt,roughness:.7,clearcoat:.15}));ball.castShadow=true;scene.add(ball);
 const wings=[];for(const s of [-1,1]){const w=new THREE.Mesh(new THREE.PlaneGeometry(.34,.16),new THREE.MeshStandardMaterial({color:'#f8fafc',side:THREE.DoubleSide,roughness:.5}));w.geometry.translate(.17*s,0,0);scene.add(w);wings.push({w,s})}
 const fireM=new THREE.MeshBasicMaterial({color:'#ff7a18',transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false});const fire=[];for(let i=0;i<40;i++){const m=new THREE.Mesh(new THREE.SphereGeometry(.07,8,6),fireM.clone());m.visible=false;scene.add(m);fire.push({m,l:0})}
 // the hoops: rim, net, a small backboard on a pole
 const rimM=new THREE.MeshStandardMaterial({color:'#ea580c',metalness:.5,roughness:.35,emissive:'#3b1200',emissiveIntensity:.4}),netM=new THREE.LineBasicMaterial({color:'#f1f5f9'}),glassM=new THREE.MeshStandardMaterial({color:'#e0f2fe',transparent:true,opacity:.25,depthWrite:false});
 const mkHoop=()=>{const g=new THREE.Group();const rim=new THREE.Mesh(new THREE.TorusGeometry(RIM,.03,10,40),rimM);rim.rotation.x=Math.PI/2;g.add(rim);
  const pts=[];for(let i=0;i<12;i++){const a=i/12*Math.PI*2,b=(i+.5)/12*Math.PI*2;pts.push(new THREE.Vector3(Math.cos(a)*RIM,0,Math.sin(a)*RIM),new THREE.Vector3(Math.cos(b)*RIM*.6,-.5,Math.sin(b)*RIM*.6))}
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),netM));const bb=new THREE.Mesh(new THREE.BoxGeometry(1.2,.8,.04),glassM);bb.position.set(0,.35,-RIM-.12);g.add(bb);scene.add(g);return g};
 const hoops=[];
 const LV=await S.intro({id:'fd',sport:'Arcade',title:'Flappy Dunk',how:['Tap to bounce the ball up. Drop it through each hoop from above.','Clip the rim and it bounces off. Miss a hoop, or hit the floor or the rafters, and the run is over.','A clean swish is worth double; three in a row and you are on fire. Hoops start moving at higher levels.']}),D=lvD(LV);
 let x=0,y=3,vy=0,score=0,swishes=0,streak=0,phase='ready',next=GAP*1.6,dead=false,hit=false,spd=SPD0+D*.9;
 const addHoop=()=>{const h=mkHoop();const hy=rand(1.5,TOP-1.6);h.position.set(next,hy,0);h.userData={y0:hy,ph:rand(0,6),mov:Math.random()<D*.8?rand(.4,1.1+D):0,done:false,touched:false};hoops.push(h);next+=GAP*(1-D*.12)};
 for(let i=0;i<6;i++)addHoop();
 const tick=()=>{hud(`${score} pts · ${swishes} swish${swishes===1?'':'es'}`);S.bug(`FLAPPY DUNK · ${['ROOKIE','PRO','ALL-STAR','MVP','LEGEND'][LV-1]}`,`${score}`)};tick();S.tip('Tap to flap');
 const flap=()=>{if(dead)return;if(phase==='ready')phase='play';vy=FLAP;SND.tone(520,.06,.08,'triangle',760);wings.forEach(w=>w.w.rotation.z=w.s*.9)};
 S.onDown=flap;S.onKey=flap;
 const die=why=>{if(dead)return;dead=true;S.haptic(120);SND.groan();S.call('GAME OVER','bad',why);S.shake(.08);setTimeout(()=>{const sc=Math.min(100,score*3);S.stop();done(sc,`${score} points from ${hoops.filter(h=>h.userData.done&&h.userData.scored).length} hoops (${swishes} swishes) in Flappy Dunk.`+S.record('fd',LV,sc))},1500)};
 S.onFrame=(dt,t)=>{fans.update(t,dt);ribT.offset.x=(t*.02)%1;
  if(window.__bfs3dAuto&&phase!=='done'){const h=hoops.find(h=>!h.userData.done&&h.position.x>x-RIM);if(h&&(y<h.position.y+.6+ (h.position.x-x)*.25)&&vy<1)flap();else if(phase==='ready')flap()}   // test hook
  if(phase==='play'&&!dead){vy-=G*dt;const py=y;y+=vy*dt;x+=spd*dt;spd+=dt*.02;
   for(const h of hoops){const u=h.userData;if(u.mov)h.position.y=u.y0+Math.sin(t*1.4+u.ph)*u.mov;
    const dx=x-h.position.x,dy=y-h.position.y,hd=Math.abs(dx);
    // the rim's two edges (seen side on): bounce off them
    for(const ex of [-RIM,RIM]){const ddx=dx-ex,dd=Math.hypot(ddx,dy);if(dd<BR+.03){const nx=ddx/dd,ny=dy/dd;const vn=vy*ny+spd*nx;if(vn<0){vy-=1.6*vn*ny}y=h.position.y+ny*(BR+.035);u.touched=true;SND.rim()}}
    // through the hoop: crossing the rim plane going down, inside the rim
    if(!u.done&&py>h.position.y&&y<=h.position.y&&hd<RIM-BR*.6){u.done=true;u.scored=true;const sw=!u.touched;score+=sw?2:1;if(sw){swishes++;streak++}else streak=0;S.combo(streak,streak>=3?'🔥':1);S.haptic(sw?[15,20,30]:12);S.pop(sw?'+2':'+1',h.position.clone(),'good');
     SND.swish();if(sw&&streak>=3){SND.cheer(.6);fans.cheer(.6)}S.call(sw?(streak>=3?'ON FIRE!':'SWISH!'):'BUCKET','good',sw?'+2':'+1');tick()}
    if(!u.done&&dx>RIM+BR){u.done=true;die('Missed the hoop')}}
   if(y<BR){y=BR;die('Hit the floor')}if(y>TOP){y=TOP;vy=Math.min(vy,0);die('Hit the rafters')}
   while(hoops.length&&hoops[0].position.x<x-8){scene.remove(hoops.shift())}if(next<x+30)addHoop()}
  if(phase==='ready'){y=3+Math.sin(t*3)*.2}
  if(dead){vy-=G*dt;y=Math.max(BR,y+vy*dt)}
  ball.position.set(x,y,0);ball.rotation.z-=dt*(spd*3);wings.forEach(w=>{w.w.position.set(x,y+.02,-.02);w.w.rotation.z+=(w.s*-.3-w.w.rotation.z)*dt*6});
  if(streak>=3&&!dead){const f=fire.find(q=>q.l<=0);if(f){f.l=.5;f.m.position.set(x-.1,y,0);f.m.visible=true}}
  fire.forEach(f=>{if(f.l>0){f.l-=dt;f.m.scale.setScalar(f.l*2);f.m.material.opacity=f.l*1.6;if(f.l<=0)f.m.visible=false}});
  camera.position.set(x+2.2,lerp(camera.position.y||3.6,clamp(y,2.6,5),dt*2),9.5);camera.lookAt(x+2.2,clamp(y,2.6,5)-.2,0);key.position.set(x+4,12,8);key.target.position.set(x,0,0)};
 return {stop:()=>S.stop()}}
