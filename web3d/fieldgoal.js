// Field Goal Challenge (football, 3D): eight kicks from 25 to 60 yards, from the hashes and the middle, into a wind you can read off
// the ribbons on the uprights. Swipe from the ball toward the posts: where you swipe aims it, how fast you swipe sets the leg (swipe
// too hard and you hook it), a curved swipe draws or fades it. Doink it off the upright and it might still go in.
// Real sizes: uprights 18 feet 6 inches apart, a 10-foot crossbar; the kick is the line of scrimmage plus 17 yards.
import {THREE,stage,lvD,player,setPose,crowd,canvasTex,noise,SND,clamp,lerp,ease,rand} from './core.js';
const YD=.9144,G=9.81,KD=.005,VMAX=28.5,HALF=2.82,BAR=3.05,UP=10.7;
const DIST=[25,32,38,43,47,51,55,60],VAL=[8,10,11,12,13,14,15,17];
function field(){return canvasTex(1536,2048,(c,w,h)=>{const s=w/48.8,X=m=>(m+24.4)*s,Z=m=>m*s;      // x -24.4..24.4 m, z 0 (the end line) .. 65 m
 for(let i=0;i<14;i++){c.fillStyle=i%2?'#2b6e34':'#31793a';c.fillRect(0,Z(9.144+(i-1)*4.572),w,4.572*s)}
 c.fillStyle='#1e3a8a';c.fillRect(0,0,w,Z(9.144));noise(c,w,h,.07,70000,'10,40,10');
 c.save();c.translate(X(0),Z(4.6));c.font=`italic 900 ${s*5.2}px "Barlow Condensed",Impact,sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillStyle='rgba(248,250,252,.9)';c.fillText('B F S',0,0);c.restore();
 c.strokeStyle='rgba(255,255,255,.9)';c.lineWidth=s*.11;c.strokeRect(X(-24.4)+2,2,w-4,h);
 for(let y=0;y<=60;y++){const z=Z(9.144+y*YD);if(y%5===0){c.lineWidth=y===0?s*.2:s*.11;c.beginPath();c.moveTo(X(-24.4),z);c.lineTo(X(24.4),z);c.stroke()}
  else{c.lineWidth=s*.1;for(const x of [-24.1,-HALF,HALF,23.5]){c.beginPath();c.moveTo(X(x),z);c.lineTo(X(x+.6),z);c.stroke()}}}
 c.fillStyle='rgba(255,255,255,.9)';c.font=`700 ${s*1.75}px "Barlow Condensed",Impact,sans-serif`;c.textAlign='center';c.textBaseline='middle';
 for(let y=10;y<=50;y+=10)for(const sx of [-1,1]){c.save();c.translate(X(sx*16.5),Z(9.144+y*YD));c.rotate(sx*Math.PI/2);c.fillText(String(y).split('').join(' '),0,0);c.restore()}},{})}
export async function start(el,done,hud){
 const S=await stage(el,{bg:'#060b1a',bloom:.32,exposure:.82,fov:30,hfov:24,envI:.12});const {scene,camera}=S;scene.fog=new THREE.Fog('#060b1a',70,190);
 const sky=new THREE.Mesh(new THREE.SphereGeometry(260,24,12),new THREE.MeshBasicMaterial({side:THREE.BackSide,fog:false,map:canvasTex(16,256,(c,w,h)=>{const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#01030a');g.addColorStop(.4,'#0c1a3e');g.addColorStop(.5,'#3b2a5a');g.addColorStop(.52,'#0a1020');g.addColorStop(1,'#01030a');c.fillStyle=g;c.fillRect(0,0,w,h)})}));scene.add(sky);
 const f=new THREE.Mesh(new THREE.PlaneGeometry(48.8,65),new THREE.MeshStandardMaterial({map:field(),roughness:.9,color:'#d3dbd3'}));f.rotation.x=-Math.PI/2;f.position.set(0,0,32.5);f.receiveShadow=true;scene.add(f);
 const out=new THREE.Mesh(new THREE.PlaneGeometry(400,400),new THREE.MeshStandardMaterial({color:'#1d4d27',roughness:1}));out.rotation.x=-Math.PI/2;out.position.set(0,-.02,40);scene.add(out);
 scene.add(new THREE.HemisphereLight('#a7c0ff','#14250f',.4));
 const key=new THREE.DirectionalLight('#fff6e4',1.7);key.position.set(15,30,45);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-20,right:20,top:25,bottom:-50,near:1,far:120});key.shadow.bias=-.0004;scene.add(key);
 // the stands on three sides, the roof and its lights, a ribbon board
 const tier=new THREE.MeshStandardMaterial({color:'#0c1222',roughness:.9});const rows=[];
 for(let r=0;r<13;r++){const y=1.8+r*.95;const a=new THREE.Mesh(new THREE.BoxGeometry(80,.95,1.3),tier);a.position.set(0,y-.47,-10-r*1.3);scene.add(a);rows.push({n:95,at:t=>new THREE.Vector3(lerp(-38,38,t),y,-10-r*1.3)});
  for(const sx of [-1,1]){const b=new THREE.Mesh(new THREE.BoxGeometry(1.3,.95,90),tier);b.position.set(sx*(30+r*1.3),y-.47,35);scene.add(b);rows.push({n:70,face:-sx*Math.PI/2,at:t=>new THREE.Vector3(sx*(30+r*1.3),y,lerp(-8,80,t))})}}
 const fans=crowd(scene,rows,{dim:.13,pal:['#1e3a8a','#f8fafc','#1e3a8a','#facc15','#dc2626','#111827','#1e3a8a']});
 const lampM=new THREE.MeshBasicMaterial({color:'#fffdf0'});for(let i=-9;i<=9;i++){const l=new THREE.Mesh(new THREE.BoxGeometry(2.6,.3,.5),lampM);l.position.set(i*4.4,19.6,-30.5);scene.add(l)}
 for(const sx of [-1,1])for(let i=0;i<10;i++){const l=new THREE.Mesh(new THREE.BoxGeometry(.5,.3,2.6),lampM);l.position.set(sx*51,19.6,-4+i*9);scene.add(l)}
 const roofM=new THREE.MeshStandardMaterial({color:'#0a0f1d',roughness:.8,metalness:.3});const rf=new THREE.Mesh(new THREE.BoxGeometry(120,.6,24),roofM);rf.position.set(0,20.2,-24);scene.add(rf);for(const sx of [-1,1]){const r2=new THREE.Mesh(new THREE.BoxGeometry(24,.6,110),roofM);r2.position.set(sx*46,20.2,35);scene.add(r2)}
 const ribT=canvasTex(2048,64,(c,w,h)=>{c.fillStyle='#030712';c.fillRect(0,0,w,h);const g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,'#facc15');g.addColorStop(.5,'#ff4fd8');g.addColorStop(1,'#facc15');c.fillStyle=g;c.font='italic 900 46px "Barlow Condensed",Impact,sans-serif';c.textBaseline='middle';c.fillText('BFS  ·  FIELD GOAL CHALLENGE  ·  BFS  ·  FIELD GOAL CHALLENGE  ·',0,h/2+2)});ribT.wrapS=THREE.RepeatWrapping;ribT.repeat.set(2,1);
 const rib=new THREE.Mesh(new THREE.BoxGeometry(76,1,.2),new THREE.MeshBasicMaterial({map:ribT,toneMapped:false}));rib.position.set(0,1.2,-9.6);scene.add(rib);
 // the goalposts: a gooseneck, the crossbar, two uprights and a ribbon on top of each that streams in the wind
 const gpM=new THREE.MeshStandardMaterial({color:'#facc15',roughness:.35,metalness:.2,emissive:'#3f2d00',emissiveIntensity:.25});const cyl=(r,l)=>new THREE.CylinderGeometry(r,r,l,14);
 const base=new THREE.Mesh(cyl(.09,BAR-.6),gpM);base.position.set(0,(BAR-.6)/2,-1.8);const neck=new THREE.Mesh(new THREE.TorusGeometry(.9,.08,10,20,Math.PI/2),gpM);neck.rotation.y=-Math.PI/2;neck.position.set(0,BAR-.6,-.9);
 const cross=new THREE.Mesh(cyl(.07,HALF*2),gpM);cross.rotation.z=Math.PI/2;cross.position.set(0,BAR,0);
 const upL=new THREE.Mesh(cyl(.055,UP),gpM);upL.position.set(-HALF,BAR+UP/2,0);const upR=upL.clone();upR.position.x=HALF;[base,neck,cross,upL,upR].forEach(m=>{m.castShadow=true;scene.add(m)});
 const pad=new THREE.Mesh(new THREE.CylinderGeometry(.22,.22,1.8,14),new THREE.MeshStandardMaterial({color:'#1e3a8a',roughness:.6}));pad.position.set(0,.9,-1.8);scene.add(pad);
 const flags=[];for(const sx of [-1,1]){const g=new THREE.PlaneGeometry(1.1,.14,10,1);g.translate(.55,0,0);const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:'#f97316',side:THREE.DoubleSide,roughness:.6,emissive:'#7c2d12',emissiveIntensity:.3}));m.position.set(sx*HALF,BAR+UP-.1,0);scene.add(m);flags.push({m,p0:Float32Array.from(g.attributes.position.array)})}
 const WN=260,wp=new Float32Array(WN*3);for(let i=0;i<WN;i++)wp.set([rand(-26,26),rand(.5,16),rand(-6,62)],i*3);
 const wind3=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(wp,3)),new THREE.PointsMaterial({color:'#e2e8f0',size:.09,transparent:true,opacity:.35,depthWrite:false}));scene.add(wind3);
 const ballT=canvasTex(256,128,(c,w,h)=>{c.fillStyle='#6b2f12';c.fillRect(0,0,w,h);noise(c,w,h,.3,6000,'40,15,5');c.fillStyle='#f8fafc';c.fillRect(w*.4,h*.47,w*.2,h*.06);for(let k=0;k<7;k++)c.fillRect(w*.42+k*w*.025,h*.4,w*.008,h*.2);c.fillRect(w*.08,0,w*.02,h);c.fillRect(w*.9,0,w*.02,h)});
 const bg=new THREE.SphereGeometry(.09,24,16);bg.scale(1,1,1.6);const ball=new THREE.Mesh(bg,new THREE.MeshStandardMaterial({map:ballT,roughness:.55}));ball.castShadow=true;scene.add(ball);
 const TR=70,trP=new Float32Array(TR*3),trail=new THREE.Line(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(trP,3)),new THREE.LineBasicMaterial({color:'#fde68a',transparent:true,opacity:.75,blending:THREE.AdditiveBlending}));trail.frustumCulled=false;scene.add(trail);let trN=0;
 // the players: the kicker, the holder and the line in front of them
 const kicker=await player('football','#1e3a8a','#facc15',3,'BFS','soccer'),holder=await player('football','#1e3a8a','#facc15',8,'','base');   // kickers and holders are built leaner than linemen
 scene.add(kicker.obj,holder.obj);kicker.play('idle');holder.play('idle');
 const _kh=new THREE.Vector3(0,1.95,0),_kp=a=>[a.obj.position,a.obj.position.clone().add(_kh)];S.keep=()=>kick&&kick.launched?[]:[].concat(_kp(kicker),_kp(holder)).filter(Boolean);   // keep the players on screen
 const line=[];for(let k=0;k<6;k++){const def=k>=3;const a=await player('football',def?'#b91c1c':'#1e3a8a',def?'#f8fafc':'#facc15',def?[90,94,97][k-3]:[62,55,71][k]);scene.add(a.obj);a.play('idle');line.push({a,def,dx:(k%3-1)*1.4+(def?.7:0)})}
 const LV=await S.intro({id:'fg',sport:'Football',title:'Field Goal Challenge',how:['Eight kicks, from 25 to 60 yards, off the hashes and the middle.','Step 1: drag left or right to set the ring on the posts. Read the ribbons on the uprights and aim into the wind (the dotted line shows the flight at the lower levels). Let go to lock it.','Step 2: hold anywhere to swing. Let go in the green: it starts at just enough leg, and the top of it is a PERFECT kick. Into the red you overswing and hook it.','Step 3: the accuracy needle sweeps. Tap as it crosses the middle line: early hooks it left, late pushes it right. It moves faster on longer kicks and higher levels.']}),D=lvD(LV);
 let i=0,pts=0,makes=0,long=0,phase='intro',kick=null,res=null,resT=0,wind=null,spot=null;
 const tick=()=>{hud(`Kick ${Math.min(i+1,8)}/8 · ${pts} pts`);S.bug(`${DIST[Math.min(i,7)]} YARDS · ${['MIDDLE','LEFT HASH','RIGHT HASH'][spot?spot.h:0]}`,`${pts} PTS`)};
 const windTxt=w=>{if(w.mph<1)return 'No wind';const ang=Math.atan2(w.x,-w.z)*180/Math.PI;const dir=Math.abs(ang)<30?'in your face':Math.abs(ang)>150?'at your back':ang>0?'left to right':'right to left';return `Wind ${w.mph} mph ${dir}`};
 const setup=()=>{const d=DIST[i];const h=i===0?0:i%3;spot={x:[0,-HALF,HALF][h],z:d*YD,h};
  const mph=Math.round((i===0?rand(0,4):rand(lerp(3,9,i/7),lerp(8,20,i/7)))*(1+D*.7));const a=rand(0,Math.PI*2),mps=mph*.44704;wind={mph,x:Math.sin(a)*mps,z:-Math.cos(a)*mps};
  holder.obj.position.set(spot.x+.45,0,spot.z+.15);holder.obj.rotation.y=-Math.PI/2;setPose(holder,'kneel',1);
  kicker.obj.position.set(spot.x-1.2,0,spot.z+2.6);kicker.obj.rotation.y=Math.atan2(1.2,-2.6);kicker.play('idle');setPose(kicker,{},0);
  line.forEach(L=>{L.a.obj.position.set(spot.x+L.dx,0,spot.z-(L.def?7.9:6.6));L.a.obj.rotation.y=L.def?0:Math.PI;setPose(L.a,'keeperReady',.9);L.a.play('idle');L.jump=null});
  ball.position.set(spot.x,.28,spot.z);ball.rotation.set(-1.25,0,0);trN=0;trail.visible=false;
  if(!S.frameShot(new THREE.Vector3(spot.x-1.2,0,spot.z+2.6),[new THREE.Vector3(-HALF,BAR+3.5,0),new THREE.Vector3(HALF,BAR+3.5,0),new THREE.Vector3(spot.x,0,spot.z)],{side:.4,look:.45,hmin:1.8,hmax:3.4,dmin:2})){camera.position.set(spot.x*.6+.3,2.2,spot.z+7.5);camera.lookAt(spot.x*.15,4.2,0)}tick();S.tip(i===0?'Drag left or right to aim into the wind · let go to lock it':windTxt(wind))};
 setup();S.call(`${DIST[0]} YARDS`,'gold','Eight kicks. Make them all.');setTimeout(()=>{phase='aim'},900);
 const ray=new THREE.Raycaster(),plane=new THREE.Plane(new THREE.Vector3(0,0,1),0),hit=new THREE.Vector3();
 const toGoal=p=>{ray.setFromCamera(new THREE.Vector2(p.x/p.w*2-1,-(p.y/p.h)*2+1),camera);return ray.ray.intersectPlane(plane,hit)?hit.clone():null};
// controls, in two calm steps: 1) drag left or right to set the ring on the posts (aim into the wind; at the lower levels a dotted
// line shows the flight, wind included); let go to lock it. 2) Hold anywhere to swing your leg: the meter fills, and the green
// starts at just enough leg to clear the bar from this distance. The top of the green is a PERFECT kick; past it you overswing
// and hook it left. No randomness: where you aim and when you let go decide it.
const VK=()=>VMAX*(1-D*.05);
const flight=(pw,tx)=>{const v=VK()*Math.min(pw,1),la=39*Math.PI/180,yaw=Math.atan2(tx-spot.x,spot.z)-(pw>1?(pw-1)*.5:0);const P=new THREE.Vector3(spot.x,.28,spot.z),V=new THREE.Vector3(Math.sin(yaw)*Math.cos(la)*v,Math.sin(la)*v,-Math.cos(yaw)*Math.cos(la)*v);
 for(let k=0;k<2000&&P.z>0;k++){const h=.005,sp=V.length();V.x+=(-KD*sp*V.x+wind.x*.12)*h;V.z+=(-KD*sp*V.z+wind.z*.08)*h;V.y+=(-G-KD*sp*V.y)*h;P.addScaledVector(V,h);if(P.y<0)return null}return P};
const needPw=()=>{let lo=.25,hi=1;if(!(flight(1,0)||{y:0}).y||flight(1,0).y<BAR+.25)return 1;for(let k=0;k<14;k++){const m=(lo+hi)/2,f=flight(m,0);if(f&&f.y>BAR+.25)hi=m;else lo=m}return hi};
const ring=new THREE.Mesh(new THREE.RingGeometry(.35,.48,40),new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.95,depthTest:false}));ring.renderOrder=9;ring.visible=false;scene.add(ring);
const chg=S.charge({fill:.95-D*.15,label:'LEG'});let aimX=0,aim0=0,sw0=null,need=.6,mode=null;
const dotM=new THREE.PointsMaterial({color:'#ffffff',size:.18,transparent:true,opacity:.8,depthWrite:false});const dotP=new Float32Array(40*3);const dots=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(dotP,3)),dotM);dots.frustumCulled=false;dots.visible=false;scene.add(dots);
const drawPath=()=>{dots.visible=D<.5&&(phase==='set'||phase==='aimdrag');if(!dots.visible)return;const pw=Math.min(1,(need+1)/2),v=VK()*pw,la=39*Math.PI/180,yaw=Math.atan2(aimX-spot.x,spot.z);
 const P=new THREE.Vector3(spot.x,.28,spot.z),V=new THREE.Vector3(Math.sin(yaw)*Math.cos(la)*v,Math.sin(la)*v,-Math.cos(yaw)*Math.cos(la)*v);let n_=0;const tot=Math.max(1,Math.round(spot.z/ (v*Math.cos(la)) /.005));
 for(let k=0;k<2000&&P.z>0&&n_<40;k++){const h=.005,sp=V.length();V.x+=(-KD*sp*V.x+wind.x*.12)*h;V.z+=(-KD*sp*V.z+wind.z*.08)*h;V.y+=(-G-KD*sp*V.y)*h;P.addScaledVector(V,h);if(k%Math.max(1,Math.round(tot/40))===0){dotP.set([P.x,P.y,P.z],n_*3);n_++}}
 dots.geometry.setDrawRange(0,n_);dots.geometry.attributes.position.needsUpdate=true;const end=flight(pw,aimX);dotM.color.set(end&&Math.abs(end.x)<HALF-.3&&end.y>BAR?'#4ade80':'#ffffff')};
let lastCurl=0;const launch=(tx,pw,curl=0)=>{lastCurl=curl;const v=VK()*Math.min(pw,1),la=39*Math.PI/180,yaw=Math.atan2(tx-spot.x,spot.z)-(pw>1?(pw-1)*.5:0);
 kick={p:new THREE.Vector3(spot.x,.28,spot.z),v:new THREE.Vector3(Math.sin(yaw)*Math.cos(la)*v,Math.sin(la)*v,-Math.cos(yaw)*Math.cos(la)*v),curl,t:-.5,launched:false,crossed:false,pw};phase='run';kicker.play('run',.1);S.tip('')};
S.onDown=p=>{if(phase==='acc'){accDone();return}if(phase!=='aim'&&phase!=='set')return;sw0=p;aim0=aimX;ring.visible=true;need=needPw();
 if(phase==='aim'){phase='aimdrag';mode='aim';drawPath()}else{mode='charge';const top=1;chg.zones([[clamp(need,0,.99),top,'green'],[top-.04,top,'green'],[1,1.15,'red']]);chg.start()}};
S.onMove=p=>{if(!sw0)return;if(mode==='charge'&&Math.abs(p.x-sw0.x)+Math.abs(p.y-sw0.y)>16){chg.hide();mode='aim';phase='aimdrag';sw0=p;aim0=aimX;return}
 if(mode==='aim'){aimX=clamp(aim0+(p.x-sw0.x)/p.w*7,-6,6);drawPath()}};
S.onUp=()=>{if(!sw0)return;sw0=null;
 if(mode==='aim'){mode=null;phase='set';drawPath();S.tip('Hold anywhere to kick · let go in the green');return}
 if(mode!=='charge')return;mode=null;const v=chg.stop();ring.visible=false;dots.visible=false;const pw=v;
 if(pw<need)S.grade(need-pw>.08?'WAY SHORT':'JUST SHORT','bad','Hold a little longer');else if(pw>1)S.grade(pw>1.06?'HOOKED IT':'OVERSWUNG','bad','Let go before the red');
 else if(pw>=.96)S.grade('PERFECT LEG','perfect','Every yard you had');else S.grade('GOOD LEG','good','Enough to get there');
 // step 3, accuracy (like Madden): the needle sweeps, tap as it crosses the middle. Off-centre hooks it (left) or pushes it (right)
 phase='acc';accPw=pw;acc.speed=(1.05+D*.75)*(1+i*.04);acc.green=clamp(.15-D*.06-i*.005,.06,.15);acc.start();S.tip('Tap as the needle crosses the middle')};
let accPw=0;const acc=S.sweep({label:'ACCURACY'});S.state=()=>({phase,i,pts,makes});   // (read by the test scripts)
const accDone=()=>{const e=acc.stop();const g=acc.green;let curl,tx=aimX;
 if(Math.abs(e)<=g*.35){curl=0;S.grade('DEAD CENTER','perfect','Straight as a string')}
 else if(Math.abs(e)<=g){curl=e*.6;S.grade(e<0?'A HAIR LEFT':'A HAIR RIGHT','good','Still on line')}
 else{curl=e*(1.6+D*.6);S.grade(e<0?'HOOKED IT':'PUSHED IT','bad',e<0?'Tapped early: it hooks left':'Tapped late: it drifts right')}
 launch(tx,accPw,curl)};
 const fail=(big,sub)=>{res='miss';resT=S.t;S.call(big,'bad',sub);SND.groan();tick()};
 const good=(big,sub)=>{res='good';resT=S.t;makes++;long=Math.max(long,DIST[i]);const v=VAL[i];pts+=v;SND.cheer(1.2);SND.whistle();fans.cheer(1);S.call(big,'good',`${sub} · +${v}`);S.confetti(new THREE.Vector3(kick.p.x,kick.p.y,-.5),130,['#facc15','#1e3a8a','#ffffff']);tick()};
 // the ball crosses the plane of the posts
 const judge=()=>{const x=kick.p.x,y=kick.p.y,ax=Math.abs(x);
  if(ax<HALF&&Math.abs(y-BAR)<.13){SND.post();if(y>=BAR)good('DOINK... GOOD!','Off the crossbar and over');else{kick.v.z*=-.3;kick.v.y*=.5;fail('DOINK!','Off the crossbar, no good')}return}   // over the bar's middle: it rolls over
  if(y<BAR){fail('NO GOOD',kick.pw<.95?'Short of the bar. Hold a little longer':'Under the bar');return}
  if(Math.abs(ax-HALF)<.16&&y<BAR+UP){SND.post();if(ax<HALF){kick.v.x*=-.35;good('DOINK... GOOD!','Off the upright and in')}else{kick.v.x*=-.4;kick.v.z*=.3;fail('DOINK!','Off the upright')}return}
  if(ax<HALF)good(ax<.5?'RIGHT DOWN THE MIDDLE':'IT IS GOOD!',`${DIST[i]} yards`);
  else fail(x<0?'WIDE LEFT':'WIDE RIGHT',Math.abs(lastCurl)>.5&&Math.sign(lastCurl)===Math.sign(x)?(lastCurl<0?'Hooked it: tap right as the needle hits the middle':'Pushed it: tap a touch sooner'):Math.abs(wind.x)>2.5?'Aim into the wind':'Line the dotted path up on the posts')};
 S.onFrame=(dt,t)=>{kicker.update(dt);holder.update(dt);line.forEach(L=>L.a.update(dt));fans.update(t,dt);ribT.offset.x=(t*.03)%1;
  if(phase==='acc'&&acc.on&&S.t-acc.t0>1.8)accDone();
  if(window.__bfs3dAuto&&phase==='aim'&&!kick)launch(-wind.x*.09*spot.z/20,Math.min(1,needPw()+.05));   // test hook
  ring.position.set(lerp(ring.position.x,aimX,Math.min(1,dt*14)),BAR+1.6,.05);
  const ws=Math.min(1,wind.mph/18),wy=Math.atan2(-wind.z,wind.x);flags.forEach(F=>{F.m.rotation.y=wy;const P=F.m.geometry.attributes.position;for(let k=0;k<P.count;k++){const x=F.p0[k*3];P.setY(k,F.p0[k*3+1]-x*(1-ws)*.8);P.setZ(k,Math.sin(t*(6+ws*10)-x*6)*.08*x*(.3+ws))}P.needsUpdate=true});
  const WP=wind3.geometry.attributes.position;for(let k=0;k<WN;k++){let x=WP.getX(k)+wind.x*dt*1.2,z=WP.getZ(k)+wind.z*dt*1.2;if(x>26)x-=52;if(x<-26)x+=52;if(z>62)z-=68;if(z<-6)z+=68;WP.setX(k,x);WP.setZ(k,z)}WP.needsUpdate=true;wind3.material.opacity=.08+ws*.4;
  if(kick){kick.t+=dt;
   if(!kick.launched){const k=clamp((kick.t+.5)/.5,0,1);kicker.obj.position.set(lerp(spot.x-1.2,spot.x-.35,k),0,lerp(spot.z+2.6,spot.z+.5,k));
    if(k<.7){if(!kick.ran){kick.ran=1;kicker.play('run',.08);kicker.rate=16}}else if(!kick.pl){kick.pl=1;kicker.stopAnim();kicker.rate=22;setPose(kicker,'kickBack',1)}
    if(kick.t>=0){kick.launched=true;kicker.rate=30;setPose(kicker,'kickStrike',1);SND.kick();line.forEach(L=>{if(L.def){setPose(L.a,'celebrate',1);L.jump=0}})}}
   else{if(!kick.f1&&kick.t>.08){kick.f1=1;kicker.rate=14;setPose(kicker,'kickThrough',1)}
    if(!kick.f2&&kick.t>.85){kick.f2=1;kicker.rate=8;setPose(kicker,{},0);kicker.play('idle',.4)}
    for(let s=0;s<6;s++){const h=dt/6,v=kick.v,sp=v.length();
     // drag, gravity, the wind pushing it, and the hook or fade from the swipe
     v.x+=(-KD*sp*v.x+wind.x*.12+kick.curl*1.4*Math.min(1,kick.t))*h;v.z+=(-KD*sp*v.z+wind.z*.08)*h;v.y+=(-G-KD*sp*v.y)*h;kick.p.addScaledVector(v,h);
     if(!kick.crossed&&kick.p.z<=0){kick.crossed=true;if(!res)judge()}
     if(kick.p.y<.09){kick.p.y=.09;v.y*=-.4;v.x*=.5;v.z*=.5}}
    ball.position.copy(kick.p);ball.rotation.x-=dt*14;
    if(trN<TR){trP.set([kick.p.x,kick.p.y,kick.p.z],trN*3);trN++;trail.geometry.setDrawRange(0,trN);trail.geometry.attributes.position.needsUpdate=true;trail.visible=true}
    line.forEach(L=>{if(L.def&&L.jump!=null){L.jump+=dt;L.a.obj.position.y=Math.max(0,Math.sin(Math.min(Math.PI,L.jump*4.5))*.75)}});
    const cz=Math.max(kick.p.z+9,9),cp=new THREE.Vector3(kick.p.x*.6,Math.max(2.2,kick.p.y*.55+1.5),cz);camera.position.lerp(cp,dt*1.6);camera.lookAt(lerp(kick.p.x,0,.5),Math.max(3.5,kick.p.y*.7),Math.min(kick.p.z-6,0));
    if(!res&&!kick.crossed&&(kick.t>6||kick.p.y<=.1&&kick.t>.5))fail('NO GOOD',kick.pw<.95?'Short. Swipe faster for more leg':'It died in the wind')}
   if(res&&S.t-resT>2.2){kick=null;res=null;i++;if(i>=8){finish();return}phase='aim';aimX=0;setup()}}};
 const finish=()=>{phase='done';setTimeout(()=>{const sc=Math.min(100,pts);S.stop();done(S.pay(LV,sc),`${makes} of 8 field goals${makes===8?', a perfect day':''}${makes?`, long of ${long} yards`:''}.`+S.record('fg',LV,sc))},800)};
 return {stop:()=>S.stop()}}
