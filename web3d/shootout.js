// Shootout (hockey, 3D): five breakaways from the blue line. Hold and drag side to side to deke (the goalie has to slide with you,
// and a quick move leaves him behind), then flick up at the net to shoot. Shoot before you run out of ice. Every goalie reads the
// game a little differently, and they get sharper as the shootout goes on. 20 points a goal. A real net: 6 feet by 4 feet.
import {THREE,stage,lvD,player,setPose,crowd,canvasTex,noise,SND,clamp,lerp,ease,rand} from './core.js';
const GW=1.83,GH=1.22,ZB=-3.35,RW=13,RC=8.5,START=21;
const GOALIES=[{n:'The Butterfly',d:'drops early and covers the ice',rt:.2,spd:4.2,drop:.05,track:5},{n:'The Brick Wall',d:'big and square to the shooter',rt:.24,spd:3.6,drop:.15,track:4,size:1.12},
 {n:'The Acrobat',d:'quick feet, takes away the corners',rt:.15,spd:5.4,drop:.3,track:6.5},{n:'The Veteran',d:'patient: waits for you to move first',rt:.17,spd:4.6,drop:.22,track:3.4,patient:1}];
function ice(){return canvasTex(1024,1536,(c,w,h)=>{const s=w/26,X=m=>(m+13)*s,Z=m=>(m+4)*s;             // x -13..13, z -4..34
 const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#eef6fb');g.addColorStop(1,'#e3eef6');c.fillStyle=g;c.fillRect(0,0,w,h);noise(c,w,h,.035,50000,'120,150,180');
 for(let k=0;k<1400;k++){c.strokeStyle=`rgba(150,170,190,${Math.random()*.12})`;c.lineWidth=1;c.beginPath();const x=Math.random()*w,y=Math.random()*h,a=Math.random()*6.28,l=Math.random()*40;c.moveTo(x,y);c.quadraticCurveTo(x+Math.cos(a)*l*.6,y+Math.sin(a)*l*.2,x+Math.cos(a)*l,y+Math.sin(a)*l);c.stroke()}   // skate marks
 c.fillStyle='rgba(200,16,46,.85)';c.fillRect(0,Z(0)-s*.025,w,s*.05);
 c.fillStyle='rgba(0,51,160,.85)';c.fillRect(0,Z(19.5)-s*.15,w,s*.3);
 c.fillStyle='rgba(200,16,46,.8)';c.fillRect(0,Z(32.3)-s*.15,w,s*.3);
 c.fillStyle='rgba(56,132,226,.55)';c.beginPath();c.moveTo(X(-1.22),Z(0));c.lineTo(X(-1.22),Z(1.37));c.arc(X(0),Z(0),1.83*s,Math.PI/2+Math.acos(1.22/1.83),Math.PI/2-Math.acos(1.22/1.83),true);c.lineTo(X(1.22),Z(0));c.fill();
 c.strokeStyle='rgba(200,16,46,.85)';c.lineWidth=s*.05;c.stroke();
 for(const sx of [-1,1]){c.beginPath();c.arc(X(sx*6.7),Z(6.1),4.57*s,0,7);c.stroke();c.fillStyle='rgba(200,16,46,.85)';c.beginPath();c.arc(X(sx*6.7),Z(6.1),.3*s,0,7);c.fill();c.beginPath();c.arc(X(sx*6.7),Z(23.7),.3*s,0,7);c.fill()}
 c.save();c.translate(X(0),Z(26));c.font=`italic 900 ${s*3.2}px "Barlow Condensed",Impact,sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillStyle='rgba(255,79,216,.35)';c.fillText('BFS',0,0);c.restore()},{})}
export async function start(el,done,hud){
 const S=await stage(el,{bg:'#04060e',bloom:.3,exposure:.72,fov:44,hfov:40,envI:.2});const {scene,camera}=S;scene.fog=new THREE.Fog('#04060e',45,110);
 const iceM=new THREE.MeshPhysicalMaterial({map:ice(),roughness:.18,clearcoat:.8,clearcoatRoughness:.08,color:'#aebccb'});const fl=new THREE.Mesh(new THREE.PlaneGeometry(26,38),iceM);fl.rotation.x=-Math.PI/2;fl.position.set(0,0,15);fl.receiveShadow=true;scene.add(fl);
 scene.add(new THREE.HemisphereLight('#c9dcff','#1b2433',.5));
 const key=new THREE.DirectionalLight('#ffffff',1.3);key.position.set(4,22,14);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-12,right:12,top:12,bottom:-24,near:1,far:60});key.shadow.bias=-.0004;scene.add(key);
 for(const [x,z] of [[-6,2],[6,2],[-6,14],[6,14],[0,8]]){const sp=new THREE.SpotLight('#f4f8ff',11,40,.6,.7,1.6);sp.position.set(x,16,z);sp.target.position.set(x*.6,0,z);scene.add(sp,sp.target)}
 // the boards (rounded in the corners), the glass above them, the crowd behind
 const path=[];for(let k=0;k<=20;k++){const a=Math.PI+k/20*Math.PI/2;path.push([-RW+RC+Math.cos(a)*RC,ZB+RC+Math.sin(a)*RC])}for(let k=0;k<=20;k++){const a=-Math.PI/2+k/20*Math.PI/2;path.push([RW-RC+Math.cos(a)*RC,ZB+RC+Math.sin(a)*RC])}
 const full=[[-RW,40],...path,[RW,40]];
 const strip=(y0,y1,mat)=>{const P=[],I=[],U=[];full.forEach(([x,z],k)=>{P.push(x,y0,z,x,y1,z);U.push(k/4,0,k/4,1);if(k<full.length-1){const b=k*2;I.push(b,b+2,b+1,b+1,b+2,b+3)}});const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setIndex(I);g.computeVertexNormals();scene.add(new THREE.Mesh(g,mat))};
 const boardT=canvasTex(512,128,(c,w,h)=>{c.fillStyle='#f8fafc';c.fillRect(0,0,w,h);c.fillStyle='#facc15';c.fillRect(0,h-16,w,16);c.fillStyle='#1e3a8a';c.font='italic 900 54px "Barlow Condensed",Impact,sans-serif';c.textAlign='center';c.fillText('BFS',w/2,72);noise(c,w,h,.05,2000)},{});boardT.wrapS=THREE.RepeatWrapping;
 strip(0,1.07,new THREE.MeshStandardMaterial({map:boardT,roughness:.5,side:THREE.DoubleSide}));
 strip(1.07,1.12,new THREE.MeshStandardMaterial({color:'#ef4444',roughness:.5,side:THREE.DoubleSide}));
 strip(1.12,3.0,new THREE.MeshStandardMaterial({color:'#dbeafe',roughness:.05,metalness:.2,transparent:true,opacity:.1,side:THREE.DoubleSide,depthWrite:false}));
 const rows=[];const tier=new THREE.MeshStandardMaterial({color:'#0b1020',roughness:.9});
 for(let r=0;r<12;r++){const y=1.5+r*.8,dz=1.6+r*1.05;const b=new THREE.Mesh(new THREE.BoxGeometry(44,.8,1.05),tier);b.position.set(0,y-.4,ZB-dz);scene.add(b);rows.push({n:70,at:t=>new THREE.Vector3(lerp(-20,20,t),y,ZB-dz)});
  for(const sx of [-1,1]){const s2=new THREE.Mesh(new THREE.BoxGeometry(1.05,.8,40),tier);s2.position.set(sx*(RW+dz),y-.4,18);scene.add(s2);rows.push({n:55,face:-sx*Math.PI/2,at:t=>new THREE.Vector3(sx*(RW+dz),y,lerp(0,38,t))})}}
 const fans=crowd(scene,rows,{dim:.14,pal:['#1e3a8a','#f8fafc','#dc2626','#1e3a8a','#facc15','#111827']});
 const jt=canvasTex(512,256,(c,w,h)=>{c.fillStyle='#020617';c.fillRect(0,0,w,h);const g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,'#22d3ee');g.addColorStop(1,'#ff4fd8');c.fillStyle=g;c.font='italic 900 96px "Barlow Condensed",Impact,sans-serif';c.textAlign='center';c.fillText('BFS',w/2,120);c.font='900 52px "Barlow Condensed",Impact,sans-serif';c.fillStyle='#f8fafc';c.fillText('SHOOTOUT',w/2,195)});
 const jb=new THREE.Group();for(let k=0;k<4;k++){const m=new THREE.Mesh(new THREE.PlaneGeometry(6,3),new THREE.MeshBasicMaterial({map:jt,toneMapped:false}));m.rotation.y=k*Math.PI/2;m.position.set(Math.sin(k*Math.PI/2)*3,0,Math.cos(k*Math.PI/2)*3);jb.add(m)}jb.position.set(0,13,32);scene.add(jb);
 const lampM=new THREE.MeshBasicMaterial({color:'#f8fbff'});for(let i=-4;i<=4;i++)for(const z of [-2,8,18]){const l=new THREE.Mesh(new THREE.BoxGeometry(1,.1,.6),lampM);l.position.set(i*3,17,z);scene.add(l)}
 // the net: red posts and crossbar, white mesh
 const postM=new THREE.MeshStandardMaterial({color:'#dc2626',roughness:.3,metalness:.4});const pc=l=>new THREE.CylinderGeometry(.03,.03,l,12);
 const pL=new THREE.Mesh(pc(GH),postM);pL.position.set(-GW/2,GH/2,0);const pR=pL.clone();pR.position.x=GW/2;const bar=new THREE.Mesh(pc(GW),postM);bar.rotation.z=Math.PI/2;bar.position.set(0,GH,0);[pL,pR,bar].forEach(m=>{m.castShadow=true;scene.add(m)});
 const netT=canvasTex(256,256,(c,w,h)=>{c.clearRect(0,0,w,h);c.strokeStyle='rgba(255,255,255,.95)';c.lineWidth=3;for(let i=0;i<=w;i+=21){c.beginPath();c.moveTo(i,0);c.lineTo(i,h);c.stroke();c.beginPath();c.moveTo(0,i);c.lineTo(w,i);c.stroke()}},{repeat:[4,3]});
 const nm=new THREE.MeshStandardMaterial({map:netT,transparent:true,alphaTest:.3,side:THREE.DoubleSide});const back=new THREE.Mesh(new THREE.PlaneGeometry(GW,GH,12,6),nm);back.position.set(0,GH/2,-1.0);back.rotation.x=-.25;scene.add(back);const back0=Float32Array.from(back.geometry.attributes.position.array);
 const top=new THREE.Mesh(new THREE.PlaneGeometry(GW,1.0),nm);top.rotation.x=Math.PI/2;top.position.set(0,GH,-.5);scene.add(top);for(const sx of [-1,1]){const sd=new THREE.Mesh(new THREE.PlaneGeometry(1.0,GH),nm);sd.rotation.y=Math.PI/2;sd.position.set(sx*GW/2,GH/2,-.5);scene.add(sd)}
 let bulge=null;
 const puck=new THREE.Mesh(new THREE.CylinderGeometry(.038,.038,.025,24),new THREE.MeshStandardMaterial({color:'#0a0a0a',roughness:.4}));puck.castShadow=true;scene.add(puck);
 const stick=new THREE.Group();const shaft=new THREE.Mesh(new THREE.BoxGeometry(.03,1.45,.022),new THREE.MeshStandardMaterial({color:'#111827',roughness:.4}));shaft.position.y=-.72;stick.add(shaft);
 const blade=new THREE.Mesh(new THREE.BoxGeometry(.3,.07,.012),new THREE.MeshStandardMaterial({color:'#f8fafc',roughness:.6}));blade.position.set(.13,-1.42,0);stick.add(blade);scene.add(stick);
 const spray=[];const sprayM=new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.7});for(let k=0;k<40;k++){const m=new THREE.Mesh(new THREE.SphereGeometry(.025,6,4),sprayM.clone());m.visible=false;scene.add(m);spray.push({m,v:new THREE.Vector3(),l:0})}
 const me=await player('hockey','#1e3a8a','#f8fafc',19,'BFS');scene.add(me.obj);me.play('idle');
 const _kh=new THREE.Vector3(0,1.95,0),_kp=a=>[a.obj.position,a.obj.position.clone().add(_kh)];S.keep=()=>[].concat(_kp(me),_kp(gk)).filter(Boolean);   // keep the players on screen
 const gk=await player('goalie','#b91c1c','#f8fafc',31);scene.add(gk.obj);gk.play('idle');
 const LV=await S.intro({id:'so',sport:'Hockey',title:'Shootout',how:['Five breakaways. Hold and drag to skate side to side. Fake one way sharply when you get close and the goalie bites.','Flick up to shoot: up-left or up-right picks that side, straight up the middle. A long flick goes high, a short one low.','Flick crisply for a SNIPE: a lazy flick is a soft wrister he can get across to, a wild one sprays. Shooting while still cutting hard costs accuracy, so settle the puck after the deke.','The ring shows your spot while you flick: green is open, red he has it. Shoot before you run out of ice.']}),D=lvD(LV);
 const G0=GOALIES[Math.floor(Math.random()*GOALIES.length)];
 // higher levels: quicker reactions, faster slides, tighter angles, a bigger goalie
 const GK={...G0,rt:G0.rt-D*.06,spd:G0.spd+D*1.6,track:G0.track+D*2,size:(G0.size||1)*(1+D*.08)};const GS=GK.size;
 const camLook=new THREE.Vector3(0,.7,-6);let n=0,goals=0,phase='intro',run=null,shot=null,res=null,resT=0,gx=0,gvx=0,gDown=0,hold=null,bite=null,lastTx=0;
 const tick=()=>{hud(`Shot ${Math.min(n+1,5)}/5 · ${goals*20} pts`);S.bug(`SHOOTER ${Math.min(n+1,5)} OF 5 · vs ${GK.n.toUpperCase()}`,`${goals} GOAL${goals===1?'':'S'}`)};
 const reset=()=>{puck.visible=true;run={x:rand(-1.5,1.5),z:START,tx:0,t:0,spd:lerp(4.8,5.6,n/4)+D*.7};run.tx=run.x;shot=null;gx=run.x*.25;gvx=0;gDown=0;bulge=null;back.geometry.attributes.position.array.set(back0);back.geometry.attributes.position.needsUpdate=true;
  bite=null;lastTx=run.tx;me.obj.position.set(run.x,0,run.z);me.obj.rotation.set(0,Math.PI,0);camera.position.set(run.x*.55+.75,1.9,run.z+3.6);camLook.set(lerp(run.x,0,.7)+.2,.7,run.z-6);camera.lookAt(camLook);me.mixer.timeScale=1;
  setPose(me,'stickReady',1);setPose(gk,'keeperReady',1);tick();S.tip(n===0?'Drag to skate and deke, flick up to shoot':'Deke, then flick before you run out of ice')};
 reset();S.call(GK.n.toUpperCase(),'gold',`In net: ${GK.d}`);setTimeout(()=>{phase='skate';SND.whistle()},1300);
 const ray=new THREE.Raycaster(),plane=new THREE.Plane(new THREE.Vector3(0,0,1),0),hitV=new THREE.Vector3();
 const toGoal=p=>{ray.setFromCamera(new THREE.Vector2(p.x/p.w*2-1,-(p.y/p.h)*2+1),camera);return ray.ray.intersectPlane(plane,hitV)?hitV.clone():null};
 // a ring on the net shows where a flick from here would go
 const ring=new THREE.Mesh(new THREE.RingGeometry(.13,.19,32),new THREE.MeshBasicMaterial({color:'#4ade80',transparent:true,opacity:.9,depthTest:false}));ring.position.z=.02;ring.visible=false;ring.renderOrder=9;scene.add(ring);
 S.onDown=p=>{if(phase!=='skate')return;hold={x0:p.x,rx:run.tx}};
 // controls (built for phones): hold and drag to skate and deke (calmly: a full-width drag is about 6 metres). To shoot, flick up:
 // up and to the left or right picks that side, straight up the middle; a long flick goes high, a short one low. The ring shows
 // the spot (green open, red covered) while you flick. Six clear targets, so it's your timing and your deke that decide it.
 let streak_=0;
 const flickOf=(p,path)=>{let a=path[0];for(const q of path)if(q.y>=a.y)a=q;const up=a.y-p.y,dx=p.x-a.x;if(up<p.h*.07)return null;   // measured from the lowest point of the drag
  const ang=Math.atan2(dx,up),col=ang<-.32?-1:ang>.32?1:0,high=up>p.h*.17;
  // how hard: the flick's speed (screen heights a second). A crisp flick is a snipe; a lazy one is a soft wrister the goalie can
  // get across to; a wild one over-cooks it and the puck sprays
  const dt_=Math.max(.016,p.t-a.t),pw=clamp(up/p.h/dt_/2.2,.4,1.5);return {x:col*.62,y:high?.95:.22,pw}};
 S.onMove=(p,path)=>{if(!hold||phase!=='skate')return;run.tx=clamp(hold.rx+(p.x-hold.x0)/p.w*6,-4.5,4.5);const f=flickOf(p,path);
  if(f){ring.visible=true;ring.position.set(f.x,f.y,.02);ring.material.color.set(covers(f.x,f.y)?'#f87171':'#4ade80')}else ring.visible=false};
 S.onUp=(p,path)=>{if(!hold||phase!=='skate'){hold=null;return}hold=null;ring.visible=false;const f=flickOf(p,path);if(!f)return;
  // shooting while still cutting hard across the ice costs accuracy: settle the puck after the deke
  const lat=Math.abs(clamp((run.tx-run.x)*6,-5.5,5.5)),q=f.pw>1.2?'over':f.pw>=.78?'snipe':'soft';
  if(q==='over')S.grade('OVERCOOKED','bad','Flicked too hard: it sprays');else if(q==='soft')S.grade('SOFT WRISTER','ok','A quicker flick beats the goalie');
  else if(lat>3.2)S.grade('OFF BALANCE','ok','Shooting mid-cut: settle the puck first');else S.grade('SNIPE','perfect','Crisp release');
  shoot(f.x,f.y,Math.min(f.pw,1.5),lat)};
 const shoot=(tx,ty,pw,lat=0)=>{if(shot)return;const from=new THREE.Vector3(run.x-.35,.03,run.z-.6);const spd=lerp(17,38,clamp((pw-.4)/.6,0,1));const wob=Math.max(0,pw-1.2)*1.4+Math.max(0,lat-3.2)*.07*(1+D);
  // a bad shot misses the way bad shots do, not by dice: over-cooked rises, shooting mid-cut drags the puck the way you're moving
  const drift=Math.sign(run.tx-run.x)||1;const to=new THREE.Vector3(tx+(lat>3.2?drift*Math.max(0,lat-3.2)*.07*(1+D):0),Math.max(.03,ty+Math.max(0,pw-1.2)*1.4*.6),0);const T=from.distanceTo(to)/spd;
  shot={from,to,T,t:0,react:GK.rt+(Math.abs(gvx)>2.5?.08:0)-n*.01};phase='shot';me.stopAnim();me.tdrop=.06;setPose(me,'stickShoot',1);SND.crack();S.tip('')};
 // where the goalie covers: a body that drops into the butterfly, pads across the ice, a glove high on his left (our right), a blocker on the other side
 const covers=(x,y)=>{const dx=x-gx,d=gDown;
  if(Math.abs(dx)<.28*GS&&y>.2+(1-d)*.3&&y<lerp(1.6,1.05,d)*GS)return 'body';
  if(d>.5&&Math.abs(dx)<.95*GS&&y<.42)return 'pad';
  if(d<.5&&Math.abs(dx)>.07&&Math.abs(dx)<.45*GS&&y<.75)return 'pad';           // standing: the five-hole between the pads stays open
  if(dx>0&&dx<.85*GS&&y>.55&&y<1.3)return 'glove';
  if(dx<0&&dx>-.7*GS&&y>.4&&y<.95)return 'blocker';
  return null};
 const result=(kind,big,sub)=>{res=kind;resT=S.t;S.call(big,kind==='goal'?'good':'bad',sub);tick()};
 S.onFrame=(dt,t)=>{me.update(dt);gk.update(dt);fans.update(t,dt);jb.rotation.y+=dt*.15;
  if(window.__bfs3dAuto&&phase==='skate'&&run.z<9&&!shot)shoot(gx>0?-.75:.75,.25,.95);   // test hook
  if(phase==='skate'||phase==='shot'){
   if(phase==='skate'){run.t+=dt;run.z-=run.spd*dt;const vx=clamp((run.tx-run.x)*6,-5.5,5.5);run.x+=vx*dt;
    if(Math.abs(vx)>3&&Math.random()<.6){const s=spray.find(q=>q.l<=0);if(s){s.l=.4;s.m.position.set(run.x,.05,run.z);s.v.set(-Math.sign(vx)*rand(1,3),rand(.5,1.5),rand(-.5,.5));s.m.visible=true}}
    if(run.z<2.4&&!shot){phase='res';result('miss','NO SHOT','Out of ice. Shoot sooner')}}
   // skating: a real stride (the run cycle, slowed and crouched), leaning into turns and turning the shoulders a little, all eased
   me.obj.position.set(run.x,0,run.z);if(phase==='skate'){me.play('run',.25);me.mixer.timeScale=.62;me.tdrop=.13}
   const lean=clamp((run.tx-run.x)*-.14,-.28,.28);me.obj.rotation.z+=(lean-me.obj.rotation.z)*(1-Math.exp(-dt*8));
   me.obj.rotation.y+=((Math.PI+clamp((run.tx-run.x)*.18,-.35,.35))-me.obj.rotation.y)*(1-Math.exp(-dt*6));
   // the goalie: on his angle a step out of the net, sliding after the puck (a quick deke leaves him behind)
   // a sharp deke inside the hash marks makes him bite: he slides the way you faked for a moment, and has to recover
   const dvx=(run.tx-lastTx)/Math.max(.016,dt);lastTx=run.tx;
   if(!shot&&!bite&&run.z<8.5&&Math.abs(dvx)>(GK.patient?20:12)-D*3)bite={dir:Math.sign(dvx),t:0};
   if(bite){bite.t+=dt;if(bite.t>.45+(1-D)*.25)bite=null}
   if(!shot){const want=bite&&bite.t<.3?clamp(gx+bite.dir*.9,-1,1):clamp(run.x*(1.6/Math.max(2,run.z+1.6)),-.75,.75);gvx=clamp((want-gx)*GK.track*(bite?1.6:1),-GK.spd*.6,GK.spd*.6);gx+=gvx*dt;if(GK.patient)gDown=Math.max(0,gDown-dt*2);else if(run.z<6)gDown=Math.min(1,gDown+dt*GK.drop*3)}
   else{shot.t+=dt;if(shot.t>shot.react){gx+=clamp(clamp(shot.to.x,-1.1,1.1)-gx,-GK.spd*dt,GK.spd*dt);if(shot.to.y<.5)gDown=Math.min(1,gDown+dt*6)}
    const k=Math.min(1,shot.t/shot.T);
    if(shot.bounce){shot.bounce.y-=9.8*dt;puck.position.addScaledVector(shot.bounce,dt);if(puck.position.y<.0125){puck.position.y=.0125;shot.bounce.y=Math.abs(shot.bounce.y)*.3;shot.bounce.x*=.8;shot.bounce.z*=.8}}
    else{puck.position.lerpVectors(shot.from,shot.to,k);puck.position.y+=Math.sin(k*Math.PI)*.05}
    // the goalie is in front of the line: a save happens where the puck meets him, and it rebounds off him (it never passes through)
    if(!res&&!shot.chk&&puck.position.z<=.75){shot.chk=1;const x=shot.to.x,y=shot.to.y,ax=Math.abs(x);const inG=ax<GW/2-.04&&y<GH-.04;const c=inG?covers(x,y):null;
     if(c){shot.saveHere=c;shot.bounce=new THREE.Vector3(Math.sign(x-gx||rand(-1,1))*rand(1.5,3.5),c==='glove'?0:rand(.5,1.5),rand(3,6));if(c==='glove'){shot.bounce.set(0,0,0);puck.visible=false}}}
    if((k>=1||shot.saveHere)&&!res){const x=shot.to.x,y=shot.to.y,ax=Math.abs(x);const post=(Math.abs(ax-GW/2)<.06&&y<GH+.03)||(Math.abs(y-GH)<.05&&ax<GW/2);
     const inG=ax<GW/2-.04&&y<GH-.04;const c=shot.saveHere||(inG&&!post?covers(x,y):null);phase='res';
     if(post&&!shot.saveHere){streak_=0;S.combo(0);S.haptic([40,20,40]);SND.post();result('miss','POST!','Ping. So close')}
     else if(!inG){streak_=0;S.combo(0);SND.groan();result('miss','WIDE','Aim inside the posts')}
     else if(c){streak_=0;S.combo(0);S.haptic(70);S.grade(Math.abs(gvx)<.4?'HE WAS SET':'HE RECOVERED','bad',Math.abs(gvx)<.4?'Make him move first: fake one way':'Shoot to the side he came from');SND.thud();SND.groan();fans.cheer(.3);result('miss',c==='glove'?'GLOVE SAVE!':c==='pad'?'PAD SAVE!':c==='blocker'?'BLOCKER SAVE!':'SAVE!',c==='pad'?'Go high when he drops':'Make him move first')}
     else{goals++;streak_=(streak_||0)+1;S.combo(streak_,streak_);S.haptic([30,30,70]);S.grade(bite?'DEKED HIM':y>.9&&ax>.55?'PICKED THE CORNER':'CLEAN FINISH',bite||y>.9?'perfect':'good',bite?'He bit on the fake':'');if(bite)S.tip('He bit on the deke');SND.horn();SND.cheer(1.3);fans.cheer(1);bulge={x,y,a:1};S.confetti(new THREE.Vector3(x,y,-.6),150,['#dc2626','#1e3a8a','#ffffff']);S.slowmo(.35,.8);
      result('goal',y>.9&&ax>.55?'TOP SHELF!':y<.35&&Math.abs(x-gx)<.15?'FIVE HOLE!':Math.abs(gvx)>2?'DEKED HIM OUT!':'SCORES!','+20')}}}}
  gk.obj.position.set(gx,0,.45);setPose(gk,gDown>.5?'butterfly':'keeperReady',1);
  // the stick follows the shooter's hands; the puck sits on the blade until the shot
  const h1=new THREE.Vector3(),h2=new THREE.Vector3();me.bones.LeftHand.getWorldPosition(h1);me.bones.RightHand.getWorldPosition(h2);stick.position.copy(h1).lerp(h2,.5);stick.lookAt(stick.position.x+.3,0,stick.position.z-1.5);stick.rotateX(-Math.PI/2+.5);
  if(!shot){const bp=new THREE.Vector3();blade.getWorldPosition(bp);puck.position.set(bp.x,.0125,bp.z-.08)}
  spray.forEach(s=>{if(s.l>0){s.l-=dt;s.v.y-=6*dt;s.m.position.addScaledVector(s.v,dt);s.m.material.opacity=s.l*1.6;if(s.l<=0)s.m.visible=false}});
  if(bulge){bulge.a=Math.max(0,bulge.a-dt*1.1);const P=back.geometry.attributes.position;for(let k=0;k<P.count;k++){const x=back0[k*3],y=back0[k*3+1]+GH/2;P.setZ(k,-Math.exp(-((x-bulge.x)**2+(y-bulge.y)**2)/.15)*bulge.a*.35)}P.needsUpdate=true}
  // the camera eases after the skater (frame-rate independent), and so does the point it looks at: no snapping on a deke
  if(run){const kp=1-Math.exp(-dt*(phase==='res'?1.2:4.5)),kl=1-Math.exp(-dt*3.5);camera.position.lerp(new THREE.Vector3(run.x*.55+.75,1.9,run.z+3.6),kp);
   camLook.lerp(new THREE.Vector3(lerp(run.x,0,.7)+.2,.7,Math.min(run.z-6,-.5)),kl);camera.lookAt(camLook)}
  if(res&&t-resT>2){res=null;n++;if(n>=5){finish();return}phase='skate';reset()}};
 S.state=()=>({phase,n,goals,res,run,gx});   // (read by the test scripts)
 const finish=()=>{phase='done';setTimeout(()=>{S.stop();done(S.pay(LV,goals*20),`${goals} of 5 in the shootout against ${GK.n}${goals===5?'. Perfect.':'.'}`+S.record('so',LV,goals*20))},900)};
 return {stop:()=>S.stop()}}
