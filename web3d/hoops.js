// Around the World (basketball, 3D): ten spots from the free-throw line out to the logo, one shot at each, worth more the
// further out you go (100 in all). Pull down to load the shot: stop inside the green band on the meter for the perfect arc,
// then flick straight up at the rim. Three makes in a row and you're ON FIRE: a bigger window and a bonus on every make.
// Real dimensions: a 10-foot rim 18 inches across, the free-throw line 15 feet from the backboard, the corner three at 22 feet.
import {THREE,stage,lvD,player,setPose,crowd,canvasTex,noise,SND,clamp,lerp,ease,rand} from './core.js';
const G=9.81,RIM_H=3.048,RIM_R=.2286,BALL_R=.12,BOARD_Z=-.38;
const SPOTS=[{n:'Free throw',x:0,z:4.19,v:6},{n:'Left block',x:-2.0,z:1.3,v:7},{n:'Right block',x:2.0,z:1.3,v:7},{n:'Left elbow',x:-2.44,z:4.19,v:8},{n:'Right elbow',x:2.44,z:4.19,v:9},
 {n:'Left corner three',x:-6.65,z:.85,v:10},{n:'Right corner three',x:6.65,z:.85,v:11},{n:'Left wing three',x:-5.15,z:5.15,v:12},{n:'Top of the key three',x:0,z:7.35,v:12},{n:'From the logo',x:0,z:12.7,v:18}];
function court(){return canvasTex(2048,2048,(c,w,h)=>{const s=w/18,X=m=>(m+9)*s,Z=m=>(m+1.6)*s;      // x -9..9, z -1.6..16.4 (the rim at 0,0)
 // maple planks
 for(let i=0;i<w;i+=22){const g=180+Math.random()*30;c.fillStyle=`rgb(${g+20},${g-30},${g-95})`;c.fillRect(i,0,22,h);for(let y=Math.random()*-400;y<h;y+=300+Math.random()*300){c.fillStyle='rgba(60,30,10,.25)';c.fillRect(i,y,22,2)}}
 noise(c,w,h,.08,120000,'90,50,20');c.fillStyle='rgba(255,255,255,.04)';for(let i=0;i<w;i+=22)c.fillRect(i,0,1,h);
 // the lane (painted), the arc, the lines
 c.fillStyle='rgba(29,78,216,.85)';c.fillRect(X(-2.44),Z(-1.6),4.88*s,(4.19+1.6)*s);
 c.strokeStyle='rgba(255,255,255,.95)';c.lineWidth=s*.05;c.strokeRect(X(-2.44),Z(-1.6),4.88*s,(4.19+1.6)*s);
 c.beginPath();c.arc(X(0),Z(4.19),1.83*s,0,Math.PI);c.stroke();c.setLineDash([s*.3,s*.3]);c.beginPath();c.arc(X(0),Z(4.19),1.83*s,Math.PI,2*Math.PI);c.stroke();c.setLineDash([]);
 c.beginPath();c.arc(X(0),Z(0),7.24*s,Math.PI-Math.acos(6.7/7.24),Math.acos(6.7/7.24),true);c.stroke();
 c.beginPath();c.moveTo(X(6.7),Z(-1.6));c.lineTo(X(6.7),Z(Math.sqrt(7.24*7.24-6.7*6.7)));c.moveTo(X(-6.7),Z(-1.6));c.lineTo(X(-6.7),Z(Math.sqrt(7.24*7.24-6.7*6.7)));c.stroke();
 c.beginPath();c.arc(X(0),Z(0),1.22*s,0,Math.PI);c.stroke();                                  // the restricted-area arc
 c.lineWidth=s*.06;c.beginPath();c.moveTo(0,Z(12.73));c.lineTo(w,Z(12.73));c.stroke();       // half court
 c.beginPath();c.arc(X(0),Z(12.73),1.83*s,Math.PI,2*Math.PI);c.stroke();
 c.save();c.translate(X(0),Z(12.73));c.fillStyle='rgba(255,79,216,.9)';c.font=`italic 900 ${s*1.4}px "Barlow Condensed",Impact,sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText('BFS',0,-s*.9);c.restore()},{})}
export async function start(el,done,hud){
 const S=await stage(el,{bg:'#04060d',bloom:.35,exposure:.82,fov:42,hfov:34,envI:.12});const {scene,camera}=S;scene.fog=new THREE.Fog('#04060d',14,40);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(18,18),new THREE.MeshPhysicalMaterial({map:court(),roughness:.38,clearcoat:.55,clearcoatRoughness:.2}));floor.rotation.x=-Math.PI/2;floor.position.set(0,0,7.4);floor.receiveShadow=true;scene.add(floor);
 const apron=new THREE.Mesh(new THREE.PlaneGeometry(80,80),new THREE.MeshStandardMaterial({color:'#0b0f1a',roughness:.9}));apron.rotation.x=-Math.PI/2;apron.position.y=-.01;scene.add(apron);
 scene.add(new THREE.HemisphereLight('#b9c7ff','#2a1a0c',.35));
 const key=new THREE.SpotLight('#fff4e0',90,40,.55,.6,1.4);key.position.set(3,14,9);key.target.position.set(0,0,3);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0003;scene.add(key,key.target);
 for(const [x,z] of [[-7,2],[7,2],[-7,11],[7,11]]){const l=new THREE.SpotLight('#eef3ff',35,40,.6,.8,1.6);l.position.set(x,13,z);l.target.position.set(x*.3,0,z*.7);scene.add(l,l.target)}
 // the stands and the crowd around the court, a scoreboard ribbon, lights in the rafters
 const tier=new THREE.MeshStandardMaterial({color:'#0d1322',roughness:.9});const rows=[];
 for(let r=0;r<9;r++){const y=.6+r*.75,z=-3.4-r*.95;const b=new THREE.Mesh(new THREE.BoxGeometry(26,.75,.95),tier);b.position.set(0,y-.37,z);scene.add(b);rows.push({n:70,at:t=>new THREE.Vector3(lerp(-12,12,t),y,z)});
  for(const sx of [-1,1]){const b2=new THREE.Mesh(new THREE.BoxGeometry(.95,.75,22),tier);b2.position.set(sx*(10.5+r*.95),y-.37,7);scene.add(b2);rows.push({n:55,face:-sx*Math.PI/2,at:t=>new THREE.Vector3(sx*(10.5+r*.95),y,lerp(-3,17,t))})}}
 const fans=crowd(scene,rows,{dim:.16});
 const ribT=canvasTex(2048,64,(c,w,h)=>{c.fillStyle='#030712';c.fillRect(0,0,w,h);const g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,'#22d3ee');g.addColorStop(.5,'#ff4fd8');g.addColorStop(1,'#22d3ee');c.fillStyle=g;c.font='italic 900 46px "Barlow Condensed",Impact,sans-serif';c.textBaseline='middle';c.fillText('BFS  ·  AROUND THE WORLD  ·  BFS  ·  AROUND THE WORLD  ·',0,h/2+2)});ribT.wrapS=THREE.RepeatWrapping;ribT.repeat.set(2,1);
 const rib=new THREE.Mesh(new THREE.BoxGeometry(24,.7,.1),new THREE.MeshBasicMaterial({map:ribT,toneMapped:false}));rib.position.set(0,.35,-3.0);scene.add(rib);
 const lampM=new THREE.MeshBasicMaterial({color:'#fffdf2'});for(let i=-5;i<=5;i++)for(const z of [0,7,14]){const l=new THREE.Mesh(new THREE.BoxGeometry(.9,.08,.5),lampM);l.position.set(i*2.2,12.5,z);scene.add(l)}
 // the basket: stanchion, padded base, glass backboard with its square, the rim, a net that moves
 const dark=new THREE.MeshStandardMaterial({color:'#1f2937',metalness:.6,roughness:.4});
 const pole=new THREE.Mesh(new THREE.BoxGeometry(.22,3.4,.22),dark);pole.position.set(0,1.7,BOARD_Z-1.9);pole.castShadow=true;scene.add(pole);
 const arm=new THREE.Mesh(new THREE.BoxGeometry(.16,.16,1.85),dark);arm.position.set(0,3.35,BOARD_Z-.98);scene.add(arm);
 const base=new THREE.Mesh(new THREE.BoxGeometry(1.4,1.0,1.4),new THREE.MeshStandardMaterial({color:'#1e3a8a',roughness:.7}));base.position.set(0,.5,BOARD_Z-2.2);base.castShadow=true;scene.add(base);
 const glass=new THREE.Mesh(new THREE.BoxGeometry(1.83,1.07,.03),new THREE.MeshStandardMaterial({color:'#e0f2fe',roughness:.05,metalness:.1,transparent:true,opacity:.22,depthWrite:false}));glass.position.set(0,RIM_H+.45,BOARD_Z-.015);scene.add(glass);
 const lineM=new THREE.MeshBasicMaterial({color:'#ffffff'});const bar=(w,h,x,y)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,.01),lineM);m.position.set(x,y,BOARD_Z+.002);scene.add(m)};
 bar(1.83,.05,0,RIM_H+.98);bar(1.83,.05,0,RIM_H-.08);bar(.05,1.07,-.9,RIM_H+.45);bar(.05,1.07,.9,RIM_H+.45);bar(.61,.04,0,RIM_H+.43);bar(.61,.04,0,RIM_H+.15);bar(.04,.3,-.29,RIM_H+.29);bar(.04,.3,.29,RIM_H+.29);
 const rimM=new THREE.MeshStandardMaterial({color:'#ea580c',metalness:.5,roughness:.35,emissive:'#3b1200',emissiveIntensity:.3});
 const rim=new THREE.Mesh(new THREE.TorusGeometry(RIM_R,.01,10,48),rimM);rim.rotation.x=Math.PI/2;rim.position.set(0,RIM_H,0);rim.castShadow=true;scene.add(rim);
 const brace=new THREE.Mesh(new THREE.BoxGeometry(.06,.03,.16),rimM);brace.position.set(0,RIM_H-.01,BOARD_Z+.08);scene.add(brace);
 // the net: 12 strands, two rings of diamonds, swaying when the ball goes through
 const NS=12,NR=6,netPts=[];for(let k=0;k<=NR;k++)for(let i=0;i<NS;i++){const a=i/NS*Math.PI*2+(k%2?Math.PI/NS:0),r=lerp(RIM_R,.13,k/NR);netPts.push(new THREE.Vector3(Math.cos(a)*r,RIM_H-k*.075,Math.sin(a)*r))}
 const net0=netPts.map(p=>p.clone());const segs=[];for(let k=0;k<NR;k++)for(let i=0;i<NS;i++){const a=k*NS+i,b=(k+1)*NS+i,c=(k+1)*NS+(i+(k%2?1:NS-1))%NS;segs.push(a,b,a,c)}
 const netG=new THREE.BufferGeometry();netG.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(segs.length*3),3));const net=new THREE.LineSegments(netG,new THREE.LineBasicMaterial({color:'#f1f5f9'}));scene.add(net);let swish=0;
 const drawNet=t=>{const P=netG.attributes.position;for(let s=0;s<segs.length;s++){const i=segs[s],p=net0[i],k=Math.floor(i/NS),wv=swish*Math.sin(t*20+k)*.03*k/NR;P.setXYZ(s,p.x*(1-swish*.25*k/NR)+wv,p.y-swish*.08*k/NR,p.z*(1-swish*.25*k/NR))}P.needsUpdate=true};
 // the ball: pebbled orange with black seams
 const bt=canvasTex(512,256,(c,w,h)=>{c.fillStyle='#d9581f';c.fillRect(0,0,w,h);noise(c,w,h,.25,26000,'60,20,0');noise(c,w,h,.1,8000,'255,190,140');c.strokeStyle='#111';c.lineWidth=5;
  c.beginPath();c.moveTo(0,h/2);c.lineTo(w,h/2);c.moveTo(w/4,0);c.lineTo(w/4,h);c.moveTo(3*w/4,0);c.lineTo(3*w/4,h);c.stroke();c.beginPath();c.ellipse(w/2,h/2,w*.18,h*.48,0,0,Math.PI*2);c.stroke()});
 const ball=new THREE.Mesh(new THREE.SphereGeometry(BALL_R,40,28),new THREE.MeshPhysicalMaterial({map:bt,roughness:.75,clearcoat:.15}));ball.castShadow=true;scene.add(ball);
 const fireP=[];const fireM=new THREE.MeshBasicMaterial({color:'#ff7a18',transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false});
 for(let i=0;i<60;i++){const m=new THREE.Mesh(new THREE.SphereGeometry(.06,8,6),fireM.clone());m.visible=false;scene.add(m);fireP.push({m,l:0})}
 // the shooter
 const me=await player('basketball','#1d4ed8','#facc15',30,'BFS');scene.add(me.obj);me.play('idle');
 const LV=await S.intro({id:'ft',sport:'Basketball',title:'Around the World',how:['Ten spots from the free-throw line out to the logo, worth more the further out you go.','Pull down for power: hold it in the green band on the meter. Slide left or right to aim; the dotted line shows the shot.','Let go to shoot (slide back up to cancel). Three makes in a row and you are ON FIRE. Higher levels show less of the line.']}),D=lvD(LV);
 // the meter (DOM): how far you've pulled, and the green band
 const meter=document.createElement('div');meter.className='a3meter';meter.innerHTML='<i class="z"></i><i class="f"></i>';S.ui.appendChild(meter);
 let n=0,pts=0,made_=0,streak=0,phase='aim',shot=null,res=null,resT=0,drag=null;
 const onFire=()=>streak>=3;
 const spot=()=>SPOTS[Math.min(n,9)],dist=()=>Math.hypot(spot().x,spot().z);
 const ideal=()=>.45+.5*clamp(dist()/13,0,1);                                     // where the green band sits for this spot
 const zoneW=()=>{const d=dist();return clamp(.14-d*.005,.06,.13)*(1-D*.4)*(onFire()?1.4:1)};   // the band narrows further out and at higher levels
 const tick=()=>{hud(`Spot ${Math.min(n+1,10)}/10 · ${pts} pts`);S.bug(`${spot().n.toUpperCase()} · ${spot().v} PTS`,`${made_} MADE${onFire()?' · 🔥 ON FIRE':''}`)};
 const place=()=>{const s=spot();me.obj.position.set(s.x,0,s.z);me.obj.rotation.set(0,Math.atan2(-s.x,-s.z),0);setPose(me,{},0);me.play('idle');
  const back=new THREE.Vector3(s.x,0,s.z).normalize();if(back.lengthSq()<.01)back.set(0,0,1);
  camera.position.set(s.x+back.x*3.2+(s.x<0?.9:-.9)*(Math.abs(s.x)>3?1:.4),2.65,s.z+back.z*3.2+.6);camera.lookAt(0,RIM_H-.25,0);
  ball.position.set(s.x,1.1,s.z);shot=null;res=null;drawMeter(0);meter.classList.remove('show');tick();
  S.tip(n===0?'Pull down for power, slide to aim, let go to shoot':'')};
 const drawMeter=pw=>{const z=meter.querySelector('.z'),f=meter.querySelector('.f');const c=ideal(),w=zoneW();z.style.bottom=(clamp(c-w,0,1.3)/1.3*100)+'%';z.style.height=(2*w/1.3*100)+'%';f.style.height=(clamp(pw,0,1.3)/1.3*100)+'%';
  f.className='f'+(Math.abs(pw-c)<w?' in':'')};
 place();S.call(spot().n.toUpperCase(),'gold','Ten spots. One shot each.');
 // aiming: pull DOWN for power (the meter), slide LEFT or RIGHT to aim, and a dotted line shows exactly where the shot will go;
 // flick up to release. At higher levels the guide shows less of the flight.
 const GN=48,gP=new Float32Array(GN*3),guide=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(gP,3)),new THREE.PointsMaterial({color:'#ffffff',size:.05,transparent:true,opacity:.85,depthWrite:false}));guide.visible=false;guide.frustumCulled=false;scene.add(guide);
 // calm on a phone: power uses half the screen height, and a full-width slide only turns the shot about 8 degrees
 const aimOf=(p,d)=>({pw:clamp(d.maxY/(p.h*.5),0,1.3),yaw:clamp((d.x-d.x0)/p.w*.14,-.14,.14)});
 const drawGuide=(pw,yaw)=>{const L=launchOf(pw,yaw);const q=L.p.clone(),v=L.v.clone();const show=Math.round(GN*(1-D*.55));let n_=0;
  for(let k=0;k<GN;k++){for(let s=0;s<3;s++){v.y-=G*.012;q.addScaledVector(v,.012)}if(k<show&&q.y>0){gP.set([q.x,q.y,q.z],k*3);n_=k+1}}guide.geometry.setDrawRange(0,n_);guide.geometry.attributes.position.needsUpdate=true;guide.visible=true;
  guide.material.color.set(L.perfect?'#4ade80':'#ffffff')};
 S.onDown=p=>{if(phase!=='aim')return;drag={y0:p.y,x0:p.x,x:p.x,maxY:0,pts:[p]};meter.classList.add('show');setPose(me,'shootSet',1)};
 S.onMove=(p,path)=>{if(!drag)return;drag.maxY=Math.max(0,p.y-drag.y0);drag.x=p.x;drag.pts.push(p);const A=aimOf(p,drag);drawMeter(A.pw);drawGuide(A.pw,A.yaw)};
 // let go to shoot (no flick needed); slide back up to where you started to cancel
 S.onUp=(p,path)=>{if(!drag)return;const d=drag;drag=null;guide.visible=false;const A=aimOf(p,d);
  if(A.pw<.1){meter.classList.remove('show');setPose(me,{},0);S.tip('Pull down for power, then let go');return}
  shoot(A.pw,A.yaw)};
 // the launch for a given power and aim: in the green band the arc is the one that drops through the middle of the rim
 const launchOf=(pw,yaw)=>{const s=spot(),c=ideal(),w=zoneW(),err=pw-c;const perfect=Math.abs(err)<w;
  const from=new THREE.Vector3(s.x,2.35,s.z).add(new THREE.Vector3(-s.x,0,-s.z).normalize().multiplyScalar(.25));
  const R=Math.hypot(from.x,from.z),H=RIM_H-from.y,th=(R>9?46:R>5.5?50:53)*Math.PI/180;
  const vNeed=Math.sqrt(G*R*R/(2*Math.cos(th)**2*(R*Math.tan(th)-H)));
  const v=vNeed*(perfect?1+err*.08:1+err*.55);const dir=Math.atan2(-from.x,-from.z)-yaw;   // sliding right turns the shot to the right on screen
  return {p:from,v:new THREE.Vector3(Math.sin(dir)*Math.cos(th)*v,Math.sin(th)*v,Math.cos(dir)*Math.cos(th)*v),perfect}};
 const shoot=(pw,yaw)=>{const L=launchOf(pw,yaw);
  shot={p:L.p.clone(),v:L.v.clone(),t:0,touched:null,made:false,maxY:L.p.y,perfect:L.perfect};
  setPose(me,'shootRelease',1);me.stopAnim();phase='fly';meter.classList.remove('show');SND.swish&&SND.tone(300,.06,.08);S.tip('')};
 const rimPts=[];for(let i=0;i<36;i++){const a=i/36*Math.PI*2;rimPts.push(new THREE.Vector3(Math.cos(a)*RIM_R,RIM_H,Math.sin(a)*RIM_R))}
 const step=(h)=>{const b=shot;b.v.y-=G*h;b.p.addScaledVector(b.v,h);b.maxY=Math.max(b.maxY,b.p.y);
  for(const r of rimPts){const d=b.p.clone().sub(r),l=d.length();if(l<BALL_R+.01){const nrm=d.divideScalar(l||1);const vn=b.v.dot(nrm);if(vn<0){b.v.addScaledVector(nrm,-(1.55)*vn);b.v.multiplyScalar(.82)}b.p.copy(r).addScaledVector(nrm,BALL_R+.011);if(!b.touched)b.touched='rim';SND.rim()}}
  if(b.p.z-BALL_R<BOARD_Z&&b.v.z<0&&Math.abs(b.p.x)<.915&&b.p.y>RIM_H-.1&&b.p.y<RIM_H+.99){b.p.z=BOARD_Z+BALL_R;b.v.z*=-.62;b.v.x*=.9;if(!b.touched)b.touched='glass';SND.thud()}
  if(b.p.y<BALL_R){b.p.y=BALL_R;b.v.y*=-.68;b.v.x*=.85;b.v.z*=.85}
  const prevAbove=b.prevY>RIM_H,below=b.p.y<=RIM_H;const hd=Math.hypot(b.p.x,b.p.z);
  if(!b.made&&prevAbove&&below&&b.v.y<0&&hd<RIM_R-BALL_R*.55+(onFire()?.035:0)){b.made=true;swish=1}
  b.prevY=b.p.y};
 S.onFrame=(dt,t)=>{me.update(dt);fans.update(t,dt);ribT.offset.x=(t*.04)%1;swish=Math.max(0,swish-dt*1.5);drawNet(t);
  if(window.__bfs3dAuto&&phase==='aim'&&!shot)shoot(ideal(),0);   // test hook
  if(shot){shot.t+=dt;for(let k=0;k<8;k++)step(dt/8);ball.position.copy(shot.p);ball.rotation.x-=dt*12;
   if(onFire()){const f=fireP.find(q=>q.l<=0);if(f){f.l=.5;f.m.position.copy(shot.p);f.m.visible=true}}
   // the camera follows the ball toward the rim
   camera.lookAt(lerp(0,shot.p.x,.3),lerp(RIM_H-.25,shot.p.y,.25),lerp(0,shot.p.z,.3));
   if(!res&&(shot.made&&shot.p.y<1.6||shot.t>3.2||(!shot.made&&shot.p.y<.5&&shot.t>.6))){res=1;resT=t;const s=spot();
    if(shot.made){made_++;streak++;let v=s.v+(streak>3?2:0);pts+=v;SND.cheer(.9);fans.cheer(.8);
     const big=!shot.touched?'SWISH!':shot.touched==='glass'?'OFF THE GLASS':'BUCKET';S.call(big,'good',`+${v}${streak===3?' · ON FIRE!':streak>3?' · on fire bonus':''}`);if(streak===3)S.confetti(new THREE.Vector3(0,RIM_H,0),120,['#ff7a18','#facc15','#ffffff']);
     if(s.v>=12||!shot.touched)S.slowmo(.45,.5)}
    else{const wasOnFire=onFire();streak=0;SND.groan();const short=shot.touched?false:Math.hypot(shot.p.x,shot.p.z)>Math.hypot(s.x,s.z)*.6&&shot.p.z>0;
     S.call(shot.touched==='rim'?'RIMMED OUT':short?'SHORT':'LONG','bad',(wasOnFire?'Fire\'s out. ':'')+(shot.perfect?'So close':'Stop inside the green band'))}tick()}
   if(res&&t-resT>1.5){n++;if(n>=10){finish();return}phase='aim';place()}}
  fireP.forEach(f=>{if(f.l>0){f.l-=dt;f.m.position.y+=dt*.6;f.m.scale.setScalar(f.l*2);f.m.material.opacity=f.l*1.6;if(f.l<=0)f.m.visible=false}})};
 const finish=()=>{phase='done';setPose(me,made_>=7?'celebrate':{},made_>=7?1:0);setTimeout(()=>{const sc=Math.min(100,pts);S.stop();done(sc,`${made_} of 10 spots made around the world${made_===10?'. Perfect.':'.'}`+S.record('ft',LV,sc))},1200)};
 return {stop:()=>S.stop()}}
