// Shootout (hockey, 3D): five breakaways from the blue line. Hold and drag side to side to deke (the goalie has to slide with you,
// and a quick move leaves him behind), then flick up at the net to shoot. Shoot before you run out of ice. Every goalie reads the
// game a little differently, and they get sharper as the shootout goes on. 20 points a goal. A real net: 6 feet by 4 feet.
import {THREE,stage,lvD,player,setPose,POSES,crowd,seatMat,floorMat,netTexture,canvasTex,noise,SND,clamp,lerp,ease,rand} from './core.js';
import {flight,goalNet} from './flight.js';
import {choose,goalBar} from './modes.js';
const GW=1.83,GH=1.22,ZB=-3.35,RW=13,RC=8.5,START=21;
const GOALIES=[{n:'The Butterfly',d:'drops early and covers the ice',rt:.2,spd:4.2,drop:.05,track:5},{n:'The Brick Wall',d:'big and square to the shooter',rt:.24,spd:3.6,drop:.15,track:4,size:1.12},
 {n:'The Acrobat',d:'quick feet, takes away the corners',rt:.15,spd:5.4,drop:.3,track:6.5},{n:'The Veteran',d:'patient: waits for you to move first',rt:.17,spd:4.6,drop:.22,track:3.4,patient:1}];
const GO=v=>`${v} goal${v===1?'':'s'}`,PT=v=>`${v} point${v===1?'':'s'}`;
// the career. k: which goalie; m: attempts; fast: extra skating speed; only 'hi' or 'lo' goals count; style: points for how you score
const EV=[
 {n:'Morning skate',d:'Five tries on a goalie who drops early. Go upstairs.',lv:0,k:0,m:5,g:[1,3,5]},
 {n:'Junior final',d:'He is big, he is square and he does not move much. Make him.',lv:.1,k:1,m:5,g:[2,3,5]},
 {n:'Top shelf only',d:'Only goals under the crossbar count.',lv:.1,k:0,m:6,only:'hi',g:[1,3,5]},
 {n:'Quick feet',d:'The Acrobat takes away the corners. Fake him out of them.',lv:.2,k:2,m:6,g:[2,4,5]},
 {n:'Show time',d:'Points for style: 10 for a goal, 10 more if he bites on the deke, 5 for a top corner, 5 for the five hole.',lv:.2,k:1,m:6,style:1,unit:PT,g:[30,60,90]},
 {n:'Along the ice',d:'Only low goals count. Get him moving, then slide it through.',lv:.25,k:1,m:6,only:'lo',g:[1,3,5]},
 {n:'Fast break',d:'You arrive in a hurry: less time to think.',lv:.3,k:0,m:6,fast:1.6,g:[2,4,6]},
 {n:'The Veteran',d:'He waits for you to move first. Be patient and be quick.',lv:.4,k:3,m:6,g:[2,4,5]},
 {n:'All-Star skills',d:'Style points again, against the best feet in the league.',lv:.45,k:2,m:7,style:1,unit:PT,g:[35,70,105]},
 {n:'Playoff overtime',d:'Seven tries, and he has read your scouting report.',lv:.55,k:3,m:7,g:[2,4,6]},
 {n:'Conference final',d:'The Brick Wall, seven tries, full speed.',lv:.65,k:1,m:7,fast:.8,g:[2,4,6]},
 {n:'Game seven',d:'Eight tries for the cup.',lv:.8,k:2,m:8,g:[3,5,7]}];
const HOW3=['Skaters keep their speed: build it with long strides, and start your turns early.','PASS goes to the man you point at. A quick pass across the front makes the goalie move, and a goalie who is moving is beaten.','SHOOT: hold, let go in the green, and point at a corner. A short hold keeps it low, a full one goes upstairs. Shooting in the middle of a hard turn drags it wide.','Push sideways and press PASS with a man on you to DEKE round his stick.','Without the puck, skate INTO the man who has it and CHECK: with speed it knocks him over, without it is a poke at the puck, and from behind it misses.','A faceoff is won by the first to move after the puck drops. Go early and you lose it.'],K3=[['← → ↑ ↓','skate'],['Space','shoot, or check'],['Shift','pass, or change man']];
const MENU={id:'so',season:{d:'Three on three for your club, full ice: seven or fourteen games, then the playoffs. An overtime loss still earns a point.',how:HOW3,keys:K3,touch:'Left thumb skates. The two buttons change with what you can do.'},sport:'Hockey',title:'Shootout',how:['Five breakaways. Hold and drag to skate side to side. Fake one way sharply when you get close and the goalie bites.','Flick up to shoot: up-left or up-right picks that side, straight up the middle. A long flick goes high, a short one low.','Flick crisply for a SNIPE: a lazy flick is a soft wrister he can get across to, a wild one sprays. Shooting while still cutting hard costs accuracy, so settle the puck after the deke.','The ring shows your spot while you flick: green is open, red he has it. Shoot before you run out of ice.'],keys:[['← →','skate and deke'],['Space','hold to wind up, let go in the green'],['← → ↑ ↓','pick your spot while you wind up']],touch:'Or use the buttons: hold HIGH or LOW, let go in the green, and pull your left thumb to a side to pick the corner.',unit:GO,events:EV,
  up:[{k:'shot',n:'Shot speed',d:'The puck gets there sooner.'},{k:'hands',n:'Soft hands',d:'A wider green on the wind-up, and you can shoot while you are still turning.'},{k:'edge',n:'Edges',d:'You cut across the ice faster, so your dekes pull him further.'}],
  modes:[{k:'three',n:'Three on three',d:'One full game on a full sheet of ice: three periods against a side at your level.',unit:v=>v>0?`Won by ${v}`:'No win yet',how:HOW3,only:1,keys:K3},{k:'sudden',n:'Sudden death',d:'Score and you go again, against a new and sharper goalie. One miss ends it.',unit:GO},
   {k:'style',n:'Style points',d:'Ten for a goal, ten more if he bites on your deke, five for a top corner, five for the five hole. Three misses and you are done.',unit:PT}],
  daily:r=>{const k=Math.floor(r()*4),o=[null,null,'hi','lo'][Math.floor(r()*4)],f=r()<.4?1.2:0;return {n:GOALIES[k].n,d:`Seven tries against ${GOALIES[k].n}${o==='hi'?', and only high goals count':o==='lo'?', and only low goals count':''}${f?', at full speed':''}.`,lv:.35,k,m:7,only:o,fast:f,g:[2,4,6]}}};
function ice(){return canvasTex(1024,1536,(c,w,h)=>{const s=w/26,X=m=>(m+13)*s,Z=m=>(m+4)*s;             // x -13..13, z -4..34
 const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#eef6fb');g.addColorStop(1,'#e3eef6');c.fillStyle=g;c.fillRect(0,0,w,h);noise(c,w,h,.035,50000,'120,150,180');
 for(let k=0;k<1400;k++){c.strokeStyle=`rgba(150,170,190,${Math.random()*.12})`;c.lineWidth=1;c.beginPath();const x=Math.random()*w,y=Math.random()*h,a=Math.random()*6.28,l=Math.random()*40;c.moveTo(x,y);c.quadraticCurveTo(x+Math.cos(a)*l*.6,y+Math.sin(a)*l*.2,x+Math.cos(a)*l,y+Math.sin(a)*l);c.stroke()}   // skate marks
 c.fillStyle='rgba(200,16,46,.85)';c.fillRect(0,Z(0)-s*.025,w,s*.05);
 c.fillStyle='rgba(0,51,160,.85)';c.fillRect(0,Z(19.5)-s*.15,w,s*.3);
 c.fillStyle='rgba(200,16,46,.8)';c.fillRect(0,Z(32.3)-s*.15,w,s*.3);
 c.fillStyle='rgba(56,132,226,.55)';c.beginPath();c.moveTo(X(-1.22),Z(0));c.lineTo(X(-1.22),Z(1.37));c.arc(X(0),Z(0),1.83*s,Math.PI/2+Math.acos(1.22/1.83),Math.PI/2-Math.acos(1.22/1.83),true);c.lineTo(X(1.22),Z(0));c.fill();
 c.strokeStyle='rgba(200,16,46,.85)';c.lineWidth=s*.05;c.stroke();
 for(const sx of [-1,1]){c.beginPath();c.arc(X(sx*6.7),Z(6.1),4.57*s,0,7);c.stroke();c.fillStyle='rgba(200,16,46,.85)';c.beginPath();c.arc(X(sx*6.7),Z(6.1),.3*s,0,7);c.fill();c.beginPath();c.arc(X(sx*6.7),Z(23.7),.3*s,0,7);c.fill()}
 c.save();c.translate(X(0),Z(26));c.font=`italic 900 ${s*3.2}px "Barlow Condensed",Impact,sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillStyle='rgba(30,58,138,.75)';c.fillText('BFS',0,0);c.restore()},{})}
export async function start(el,done,hud,cfg){
 const iceGame=k=>import('./hockey.js').then(m=>m.start(el,done,hud,k,MENU,start));if(cfg&&(cfg.k==='season'||cfg.k==='three'))return iceGame(cfg);
 const S=await stage(el,{lens:{fall:.55,grade:[.96,1,1.05],con:1.06,sat:1.08},bg:'#04060e',bloom:.3,exposure:.92,fov:44,hfov:40,envI:.6,env:'arena',ground:'#c9d6e2'});const {scene,camera}=S;const mir=S.mirror();scene.fog=new THREE.Fog('#04060e',45,110);
 const iceM=floorMat(ice(),'ice',mir);iceM.color.set('#c3ced8');const fl=new THREE.Mesh(new THREE.PlaneGeometry(26,38),iceM);fl.rotation.x=-Math.PI/2;fl.position.set(0,0,15);fl.receiveShadow=true;scene.add(fl);mir.hide.push(fl);
 scene.add(new THREE.HemisphereLight('#c9dcff','#1b2433',.5));
 const key=new THREE.DirectionalLight('#ffffff',1.3);key.position.set(4,22,14);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-12,right:12,top:12,bottom:-24,near:1,far:60});key.shadow.bias=-.0004;scene.add(key);
 for(const [x,z] of [[-6,2],[6,2],[-6,14],[6,14],[0,8]]){const sp=new THREE.SpotLight('#f4f8ff',11,40,.6,.7,1.6);sp.position.set(x,16,z);sp.target.position.set(x*.6,0,z);scene.add(sp,sp.target)}
 // the boards (rounded in the corners), the glass above them, the crowd behind
 const path=[];for(let k=0;k<=20;k++){const a=Math.PI+k/20*Math.PI/2;path.push([-RW+RC+Math.cos(a)*RC,ZB+RC+Math.sin(a)*RC])}for(let k=0;k<=20;k++){const a=-Math.PI/2+k/20*Math.PI/2;path.push([RW-RC+Math.cos(a)*RC,ZB+RC+Math.sin(a)*RC])}
 const full=[[-RW,40],...path,[RW,40]];
 const strip=(y0,y1,mat)=>{const P=[],I=[],U=[];let L=0;full.forEach(([x,z],k)=>{P.push(x,y0,z,x,y1,z);if(k)L+=Math.hypot(x-full[k-1][0],z-full[k-1][1]);U.push(L/4.2,0,L/4.2,1);if(k<full.length-1){const b=k*2;I.push(b,b+2,b+1,b+1,b+2,b+3)}});const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setIndex(I);g.computeVertexNormals();scene.add(new THREE.Mesh(g,mat))};
 const boardT=canvasTex(1024,256,(c,w,h)=>{c.scale(2,2);w/=2;h/=2;c.fillStyle='#eef1f4';c.fillRect(0,0,w,h);c.fillStyle='#facc15';c.fillRect(0,h-16,w,16);c.fillStyle='#1e3a8a';c.font='italic 900 54px "Barlow Condensed",Impact,sans-serif';c.textAlign='center';c.fillText('BFS',w*.3,82);c.font='700 30px "Barlow Condensed",Impact,sans-serif';c.fillStyle='#475569';c.fillText('SHOOTOUT',w*.72,76);c.fillStyle='rgba(20,30,50,.35)';c.fillRect(0,0,2,h);for(let k=0;k<60;k++){c.strokeStyle=`rgba(30,34,44,${Math.random()*.22})`;c.lineWidth=1+Math.random()*1.5;const x=Math.random()*w,y=60+Math.random()*50;c.beginPath();c.moveTo(x,y);c.lineTo(x+(Math.random()-.5)*46,y+(Math.random()-.5)*8);c.stroke()}},{});boardT.wrapS=THREE.RepeatWrapping;
 strip(0,1.07,new THREE.MeshStandardMaterial({map:boardT,roughness:.5,side:THREE.DoubleSide}));
 strip(1.07,1.12,new THREE.MeshStandardMaterial({color:'#ef4444',roughness:.5,side:THREE.DoubleSide}));
 strip(1.12,3.0,new THREE.MeshStandardMaterial({color:'#dbeafe',roughness:.05,metalness:.2,transparent:true,opacity:.1,side:THREE.DoubleSide,depthWrite:false}));
 const rows=[];const tier=seatMat(44,'#1d2f5c'),tier2=seatMat(40,'#1d2f5c');
 for(let r=0;r<12;r++){const y=1.5+r*.8,dz=1.6+r*1.05;const b=new THREE.Mesh(new THREE.BoxGeometry(44,.8,1.05),tier);b.position.set(0,y-.4,ZB-dz);scene.add(b);rows.push({n:86,at:t=>new THREE.Vector3(lerp(-20,20,t),y,ZB-dz)});
  for(const sx of [-1,1]){const s2=new THREE.Mesh(new THREE.BoxGeometry(40,.8,1.05),tier2);s2.rotation.y=-sx*Math.PI/2;s2.position.set(sx*(RW+dz),y-.4,18);scene.add(s2);rows.push({n:74,face:-sx*Math.PI/2,at:t=>new THREE.Vector3(sx*(RW+dz),y,lerp(0,38,t))})}}
 const fans=crowd(scene,rows,{dim:.2,pal:['#1e3a8a','#f8fafc','#dc2626','#1e3a8a','#facc15','#111827']});
 const jt=canvasTex(512,256,(c,w,h)=>{c.fillStyle='#020617';c.fillRect(0,0,w,h);const g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,'#22d3ee');g.addColorStop(1,'#ff4fd8');c.fillStyle=g;c.font='italic 900 96px "Barlow Condensed",Impact,sans-serif';c.textAlign='center';c.fillText('BFS',w/2,120);c.font='900 52px "Barlow Condensed",Impact,sans-serif';c.fillStyle='#f8fafc';c.fillText('SHOOTOUT',w/2,195)});
 const jb=new THREE.Group();for(let k=0;k<4;k++){const m=new THREE.Mesh(new THREE.PlaneGeometry(6,3),new THREE.MeshBasicMaterial({map:jt,toneMapped:false}));m.rotation.y=k*Math.PI/2;m.position.set(Math.sin(k*Math.PI/2)*3,0,Math.cos(k*Math.PI/2)*3);jb.add(m)}jb.position.set(0,13,32);scene.add(jb);
 const lampM=new THREE.MeshBasicMaterial({color:'#f8fbff'});for(let i=-4;i<=4;i++)for(const z of [-2,8,18]){const l=new THREE.Mesh(new THREE.BoxGeometry(1,.1,.6),lampM);l.position.set(i*3,17,z);scene.add(l)}
 // the net: red posts and crossbar, white mesh
 const postM=new THREE.MeshStandardMaterial({color:'#dc2626',roughness:.3,metalness:.4});const pc=l=>new THREE.CylinderGeometry(.03,.03,l,12);
 const pL=new THREE.Mesh(pc(GH),postM);pL.position.set(-GW/2,GH/2,0);const pR=pL.clone();pR.position.x=GW/2;const bar=new THREE.Mesh(pc(GW),postM);bar.rotation.z=Math.PI/2;bar.position.set(0,GH,0);[pL,pR,bar].forEach(m=>{m.castShadow=true;scene.add(m)});
 const netT=netTexture(6,4,true);const nm=new THREE.MeshStandardMaterial({map:netT,transparent:true,alphaTest:.18,side:THREE.DoubleSide});const back=new THREE.Mesh(new THREE.PlaneGeometry(GW,GH,12,6),nm);back.position.set(0,GH/2,-1.0);back.rotation.x=-.25;scene.add(back);const back0=Float32Array.from(back.geometry.attributes.position.array);
 const top=new THREE.Mesh(new THREE.PlaneGeometry(GW,1.0),nm);top.rotation.x=Math.PI/2;top.position.set(0,GH,-.5);scene.add(top);for(const sx of [-1,1]){const sd=new THREE.Mesh(new THREE.PlaneGeometry(1.0,GH),nm);sd.rotation.y=Math.PI/2;sd.position.set(sx*GW/2,GH/2,-.5);scene.add(sd)}
 let bulge=null;
 const puck=new THREE.Mesh(new THREE.CylinderGeometry(.038,.038,.025,24),new THREE.MeshStandardMaterial({color:'#0a0a0a',roughness:.4}));puck.castShadow=true;scene.add(puck);
 // sticks, built from the top of the shaft (the origin) down the -y axis: a carbon shaft with a taped top, and a curved, taped blade.
 // A goalie's is wider low down (the paddle). layStick() lays one from a hand to a point on the ice, blade flat behind the puck
 const mkStick=(g,L=1.36)=>{const G=new THREE.Group(),car=new THREE.MeshPhysicalMaterial({color:g?'#e7eaee':'#16181c',roughness:.35,clearcoat:.6}),tape=new THREE.MeshStandardMaterial({color:g?'#f1f3f5':'#0c0d0f',roughness:.95}),wt=new THREE.MeshStandardMaterial({color:'#eef0f2',roughness:.95}),box=(w,h,d,m,y,x=0)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,0);o.castShadow=true;G.add(o);return o};
  box(.032,L,.021,car,-L/2);box(.037,.16,.026,wt,-.07);if(g)box(.085,.62,.024,car,-L+.31);else{const s_=box(.0335,.5,.0225,new THREE.MeshPhysicalMaterial({color:'#1e3a8a',roughness:.35,clearcoat:.6}),-L*.55);s_.castShadow=false}
  const H=g?.095:.075,W=g?.39:.31,sh=new THREE.Shape();sh.moveTo(-.03,0);sh.lineTo(W*.86,-.004);sh.quadraticCurveTo(W,0,W,H*.45);sh.quadraticCurveTo(W*.97,H*.9,W*.8,H*.95);sh.lineTo(.02,H);sh.lineTo(-.03,H*1.35);const bg=new THREE.ExtrudeGeometry(sh,{depth:.010,bevelEnabled:true,bevelSize:.002,bevelThickness:.002,bevelSegments:2,curveSegments:10});
  const bp=bg.attributes.position;for(let k=0;k<bp.count;k++){const u=Math.max(0,bp.getX(k))/W;bp.setZ(k,bp.getZ(k)-.005+u*u*.028)}bg.computeVertexNormals();const bl=new THREE.Group(),bm=new THREE.Mesh(bg,tape);bm.castShadow=true;bl.add(bm);bl.position.y=-L-.012;G.add(bl);G.L=L;G.bl=bl;scene.add(G);return G};
 // blade: which way the toe points (world, along the ice)
 const _sx=new THREE.Vector3(),_sy=new THREE.Vector3(),_sz=new THREE.Vector3(),_sm=new THREE.Matrix4();
 const layStick=(G,top,low,toe)=>{_sy.copy(top).sub(low).normalize();G.position.copy(low).addScaledVector(_sy,G.L);_sx.copy(toe).addScaledVector(_sy,-toe.dot(_sy)).normalize();_sz.crossVectors(_sx,_sy);G.quaternion.setFromRotationMatrix(_sm.makeBasis(_sx,_sy,_sz));
  G.bl.rotation.z=Math.asin(clamp(-_sx.y,-.9,.9))};   // the blade lies flat whatever the angle of the shaft
 const stick=mkStick(0),gstick=mkStick(1,1.12);
 const spray=[];const sprayM=new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.7});for(let k=0;k<40;k++){const m=new THREE.Mesh(new THREE.SphereGeometry(.025,6,4),sprayM.clone());m.visible=false;scene.add(m);spray.push({m,v:new THREE.Vector3(),l:0})}
 const me=await player('hockey','#1e3a8a','#f8fafc',19,'BFS');scene.add(me.obj);me.play('idle');me.grip={L:.85,R:.85};
 const _kh=new THREE.Vector3(0,1.95,0),_kp=a=>[a.obj.position,a.obj.position.clone().add(_kh)];S.keep=()=>[].concat(_kp(me),_kp(gk)).filter(Boolean);   // keep the players on screen
 const gk=await player('goalie','#b91c1c','#f8fafc',31);scene.add(gk.obj);gk.play('idle');
 const GM=await choose(S,MENU,cfg,c=>{S.stop();start(el,done,hud,c)},done);
 if(GM.k==='season'||GM.k==='three'){S.stop();return iceGame({k:GM.k,lv:GM.lv})}
 const LV=GM.lv,MO=GM.k,EVT=GM.ev,CL=MO==='classic',D=GM.D,M=EVT?EVT.m:5,STY=MO==='style'||!!(EVT&&EVT.style),goal=goalBar(S,GM,{unit:GO}),HND=GM.up('hands'),LAT=3.2+HND*.25,VX=5.5+GM.up('edge')*.4;let misses=0,sty=0,cnt=0;
 let G0=GOALIES[EVT?EVT.k:Math.floor(GM.rnd()*GOALIES.length)];
 // higher levels: quicker reactions, faster slides, tighter angles, a bigger goalie
 const mkG=(q,D)=>({patient:0,...q,rt:q.rt-D*.06,spd:q.spd+D*1.6,track:q.track+D*2,size:(q.size||1)*(1+D*.08)});const GK=mkG(G0,D);let GS=GK.size;
 const camLook=new THREE.Vector3(0,.7,-6);
 // over his shoulder: on a wide screen a longer lens from further back, so the goalie is big enough to read and never hidden behind the shooter
 const camAt=v=>camera.aspect<.9?v.set(run.x*.5+1.05,2.7,run.z+3.8):v.set(run.x*.5+1.75,2.55,run.z+6.2);let wideL=null;const lensFor=()=>{const w=camera.aspect>=.9;if(w!==wideL){wideL=w;S.lens(w?29:44,w?0:40)}};const took_=[];let n=0,goals=0,phase='intro',run=null,shot=null,res=null,resT=0,gx=0,gvx=0,gDown=0,hold=null,bite=null,lastTx=0;
 const val=()=>STY?sty:EVT&&EVT.only?cnt:goals,tick=()=>{hud(CL?`Shot ${Math.min(n+1,5)}/5 · ${goals*20} pts`:STY?PT(sty):GO(val()));S.board({style:'nhl',t:[{n:'BFS',v:STY?sty:val(),c:'#1e3a8a',k:STY||MO==='sudden'?null:took_,of:M}],c:[[`v ${GK.n}`,'hi'],MO==='sudden'?'One miss ends it':MO==='style'?`${3-misses} miss${misses===2?'':'es'} left`:`Shooter ${Math.min(n+1,M)}/${M}`]});goal(val());if(CL)GM.say(goals*20)};
 const EZ=D<.15?.03:0,ZL=.74-D*.01-HND*.012-EZ,ZH=.92-D*.05+HND*.01+EZ,chg=S.charge({fill:.62-D*.1,label:'SHOT'});chg.zones([[0,.5,'amber'],[ZL,ZH,'green'],[1,1.15,'red']]);let wind=null;
 // skating, worked out every frame: one leg drives out and back while the other glides under him, knees deep, hips swaying over
 // the gliding skate; both hands on the stick, which rolls the puck from side to side (his own frame: x left, y up, z ahead)
 const SKATE={Spine:[0,1,.72],Head:[0,1,.25],hR:[-.14,1.0,.30],hL:[.08,.70,.56],eR:[-1,-.35,-.5],eL:[1,-.45,-.3],gR:.9,gL:.9,RightUpLeg:[-.1,-1,.7],RightLeg:[0,-1,-.5],LeftUpLeg:[.1,-1,.7],LeftLeg:[0,-1,-.5]};
 let stride=0,fol=0,swingK='wrist',stop_=0;const top3=new THREE.Vector3(),low3=new THREE.Vector3(),toe3=new THREE.Vector3();
 const skate=(dt,push,turn)=>{stride+=dt*(4.6+push*1.6);const P=me.pose,k=.35+.65*push,sL=Math.max(0,Math.sin(stride)),sR=Math.max(0,-Math.sin(stride)),w=Math.sin(stride);
  for(const [n,q,p] of [['Left',1,sL*k],['Right',-1,sR*k]]){const e=p*p*(3-2*p);P[n+'UpLeg']=[q*(.10+.52*e),-1,.78-1.05*e];P[n+'Leg']=[q*(.03+.40*e),-1,-.62+.02*e];}
  P.Spine=[-w*.07*k-turn*.10,1,.74];P.Head=[turn*.1,1,.2];return w*k};
 // the stick and both hands: idle dribble, or the shot's follow-through (fol runs 0 to 1)
 // winding up: from far out a slap shot (the blade goes up behind him while the puck waits on the ice), from close in a wrist shot (he
 // draws the puck back by his skate and sweeps it), and across his body it comes off the backhand
 const stickAt=(dt,turn)=>{const P=me.pose,d=Math.sin(S.t*7.2)*(wind?.15:1),B=[.36+d*.15+turn*.22,.045,1.02-Math.abs(d)*.06],T=[-.15+d*.03+turn*.05,1.0,.32];
  if(wind){swingK=wind.side<0&&turn<-.25?'back':run&&run.z>9?'slap':'wrist';wind.u=Math.min(1,(wind.u||0)+dt*2.3);const u=ease(wind.u),q=swingK==='slap'?[.78,1.42,-.62]:swingK==='back'?[-.52,.05,.62]:[.62,.045,.18];for(let i=0;i<3;i++)B[i]=lerp(B[i],q[i],u);const h=swingK==='slap'?[.10,1.30,.20]:swingK==='back'?[.16,1.02,.36]:[-.05,1.02,.44];for(let i=0;i<3;i++)T[i]=lerp(T[i],h[i],u);P.Spine=[P.Spine[0]+(swingK==='slap'?.16:.08)*u,1,P.Spine[2]-(swingK==='slap'?.10:-.10)*u];P.twC=(swingK==='back'?-.35:.5)*u}else if(!(fol>0))P.twC=0;
  if(fol>0){const u=fol<.45?ease(fol/.45):1,v=fol<.45?0:ease((fol-.45)/.55);P.twC=lerp(lerp(.45,-.55,u),0,v)*(swingK==='back'?-1:1);if(swingK==='slap'&&fol<.45)B[0]+=.1;B[0]=lerp(lerp(.40,.22,u),.36,v);B[1]=lerp(lerp(.06,.86,u),.05,v);B[2]=lerp(lerp(.95,1.45,u),1.02,v);T[0]=lerp(lerp(-.15,-.22,u),-.15,v);T[1]=lerp(lerp(1.0,1.06,u),1.0,v);T[2]=lerp(lerp(.32,.16,u),.32,v)}
  P.hR=T;P.hL=[lerp(T[0],B[0],.36),lerp(T[1],B[1],.36),lerp(T[2],B[2],.36)];me.obj.updateMatrixWorld(true);low3.set(...B);me.obj.localToWorld(low3);me.bones.RightHandMiddle1.getWorldPosition(top3);toe3.set(1,0,.25).applyQuaternion(me.obj.quaternion);layStick(stick,top3,low3,toe3)};
 const reset=()=>{GM.round(n);puck.visible=true;wind=null;chg.hide();run={x:GM.rand(-1.5,1.5),z:START,tx:0,t:0,spd:lerp(4.8,5.6,Math.min(1,n/4))+D*.7+(EVT&&EVT.fast||0)};run.tx=run.x;shot=null;stop_=0;swingK='wrist';gx=run.x*.25;gvx=0;gDown=0;bulge=null;back.geometry.attributes.position.array.set(back0);back.geometry.attributes.position.needsUpdate=true;
  bite=null;lastTx=run.tx;me.obj.position.set(run.x,0,run.z);me.obj.rotation.set(0,Math.PI,0);lensFor();camAt(camera.position);camLook.set(lerp(run.x,0,.7)+.2,.7,run.z-6);camera.lookAt(camLook);me.mixer.timeScale=1;
  me.rate=14;setPose(me,SKATE,1,true);gk.rate=13;setPose(gk,'goalie',1,true);gk.obj.scale.setScalar(1+(GS-1)*.5);stride=0;fol=0;tick();S.tip(n===0?'Drag to skate and deke, flick up to shoot':'Deke, then flick before you run out of ice')};
 reset();S.call(GK.n.toUpperCase(),'gold',`In net: ${GK.d}`);setTimeout(()=>{phase='skate';SND.whistle()},1300);
 const ray=new THREE.Raycaster(),plane=new THREE.Plane(new THREE.Vector3(0,0,1),0),hitV=new THREE.Vector3();
 const toGoal=p=>{ray.setFromCamera(new THREE.Vector2(p.x/p.w*2-1,-(p.y/p.h)*2+1),camera);return ray.ray.intersectPlane(plane,hitV)?hitV.clone():null};
 // a ring on the net shows where a flick from here would go
 const ring=new THREE.Mesh(new THREE.RingGeometry(.13,.19,32),new THREE.MeshBasicMaterial({color:'#4ade80',transparent:true,opacity:.9,depthTest:false}));ring.position.z=.02;ring.visible=false;ring.renderOrder=9;scene.add(ring);
 S.onDown=p=>{if(phase!=='skate')return;hold={x0:p.x,rx:run.tx}};
 // controls (built for phones): hold and drag to skate and deke (calmly: a full-width drag is about 6 metres). To shoot, flick up:
 // up and to the left or right picks that side, straight up the middle; a long flick goes high, a short one low. The ring shows
 // the spot (green open, red covered) while you flick. Six clear targets, so it's your timing and your deke that decide it.
 let streak_=0,add_=0;
 const flickOf=(p,path)=>{let a=path[0];for(const q of path)if(q.y>=a.y)a=q;const up=a.y-p.y,dx=p.x-a.x;if(up<p.h*.07)return null;   // measured from the lowest point of the drag
  const ang=Math.atan2(dx,up),col=ang<-.32?-1:ang>.32?1:0,high=up>p.h*.17;
  // how hard: the flick's speed (screen heights a second). A crisp flick is a snipe; a lazy one is a soft wrister the goalie can
  // get across to; a wild one over-cooks it and the puck sprays
  const dt_=Math.max(.016,p.t-a.t),pw=clamp(up/p.h/dt_/2.2,.4,1.5);return {x:col*.62,y:high?.95:.22,pw}};
 // the same shot from a button or the space bar: hold to wind up, let go in the green. While you wind up, the arrows (or your other
 // thumb) pick the side; the button (or up and down) picks high or low
 const windUp=hi=>{if(phase!=='skate'||wind)return;wind={side:0,hi,x0:null,lat:0};chg.start();if(hold)wind.x0=hold.last??null};
 const letFly=()=>{if(!wind)return;const w=wind;wind=null;const v=chg.stop();ring.visible=false;hold=null;if(phase!=='skate')return;const lo=ZL,hi_=ZH,f={x:w.side*.62,y:w.hi?.95:.22};
  const pw=v>hi_?1.21+(v-hi_)*1.2:v>=lo?1.05:lerp(.4,.76,v/lo);release(f.x,f.y,pw,v>hi_?'over':v>=lo?'snipe':'soft')};
 S.act={down:()=>windUp(!!S.touch),up:letFly};S.act2={down:()=>windUp(false),up:letFly};S.pads([{a:'act',label:'HIGH'},{a:'act2',label:'LOW'}]);S.stick(true,1);
 const release=(x,y,pw,q)=>{const lat=Math.abs(clamp((run.tx-run.x)*6,-VX,VX));
  if(q==='over')S.grade('OVERCOOKED','bad','Too hard: it sprays');else if(q==='soft')S.grade('SOFT WRISTER','ok','More on it beats the goalie');
  else if(lat>LAT)S.grade('OFF BALANCE','ok','Shooting mid-cut: settle the puck first');else S.grade('SNIPE','perfect','Crisp release');shoot(x,y,Math.min(pw,1.5),lat)};
 S.onMove=(p,path)=>{if(hold)hold.last=p.x;if(wind){if(wind.x0==null)wind.x0=p.x;const d=(p.x-wind.x0)/Math.min(p.w,p.h);wind.side=d<-.05?-1:d>.05?1:0;return}if(!hold||phase!=='skate')return;run.tx=clamp(hold.rx+(p.x-hold.x0)/Math.min(p.w,p.h*1.1)*6,-4.5,4.5);const f=flickOf(p,path);
  if(f){ring.visible=true;ring.position.set(f.x,f.y,.02);ring.material.color.set(covers(f.x,f.y)?'#f87171':'#4ade80')}else ring.visible=false};
 S.onUp=(p,path)=>{if(wind){hold=null;wind.x0=null;return}if(!hold||phase!=='skate'){hold=null;return}hold=null;ring.visible=false;const f=flickOf(p,path);if(!f)return;
  // shooting while still cutting hard across the ice costs accuracy: settle the puck after the deke
  release(f.x,f.y,f.pw,f.pw>1.2?'over':f.pw>=.78?'snipe':'soft')};
 const shoot=(tx,ty,pw,lat=0)=>{if(shot)return;const from=new THREE.Vector3(puck.position.x,.03,puck.position.z);const spd=lerp(17,38,clamp((pw-.4)/.6,0,1))*(1+GM.up('shot')*.04);
  S.read([['Shot speed',`${Math.round(spd*2.237)} mph`,spd>33?'good':spd>25?'ok':'bad'],['Aim',`${ty>.6?'High':'Low'} ${Math.abs(tx)<.2?'middle':tx<0?'left':'right'}`],['Balance',lat>LAT?'Mid-cut':'Set',lat>LAT?'bad':'good'],['Range',`${Math.round(from.z*3.281)} ft`]],{title:'Shot'});
  // a bad shot misses the way bad shots do, not by dice: over-cooked rises, shooting mid-cut drags the puck the way you're moving
  const drift=Math.sign(run.tx-run.x)||1;const to=new THREE.Vector3(tx+(lat>LAT?drift*Math.max(0,lat-LAT)*.07*(1+D):0),Math.max(.03,ty+Math.max(0,pw-1.2)*1.4*.6),0);const T=from.distanceTo(to)/spd;
  fol=.001;const F=goalNet(flight('puck',from),{w:GW,h:GH,depth:1.0,post:.03,slope:.22}).aim(to,T);F.v.y=Math.max(F.v.y,0);shot={from,to,T,F,kind:swingK,t:0,react:GK.rt+(Math.abs(gvx)>2.5?.08:0)-Math.min(n,8)*.01};phase='shot';SND.crack();S.tip('')};
 // where the goalie covers: a body that drops into the butterfly, pads across the ice, a glove high on his left (our right), a blocker on the other side
 const covers=(x,y)=>{const dx=x-gx,d=gDown;
  if(Math.abs(dx)<.28*GS&&y>.2+(1-d)*.3&&y<lerp(1.6,1.05,d)*GS)return 'body';
  if(d>.5&&Math.abs(dx)<.95*GS&&y<.42)return 'pad';
  if(d<.5&&Math.abs(dx)>.07&&Math.abs(dx)<.45*GS&&y<.75)return 'pad';           // standing: the five-hole between the pads stays open
  if(dx>0&&dx<.85*GS&&y>.55&&y<1.3)return 'glove';
  if(dx<0&&dx>-.7*GS&&y>.4&&y<.95)return 'blocker';
  return null};
 const result=(kind,big,sub)=>{res=kind;resT=S.t;S.call(big,kind==='goal'?'good':'bad',sub);tick()};
 const flyPuck=dt=>{const F=shot.F;F.step(dt);puck.position.copy(F.p);if(F.rang&&!shot.rang){shot.rang=1;if(res==='goal')SND.post()}if(F.held>.002&&res==='goal')bulge={x:F.p.x,y:F.p.y,a:Math.max(F.held*2.2,.02)};puck.rotation.x=lerp(puck.rotation.x,F.p.y>.05?Math.sin(shot.t*40)*.25:0,Math.min(1,dt*14));puck.rotation.y+=dt*(F.p.y>.05?38:6)};
 S.focus=()=>Math.abs(camera.position.z)+3;
 S.onFrame=(dt,t)=>{gk.look=puck.position;me.update(dt);gk.update(dt);fans.update(t,dt);jb.rotation.y+=dt*.15;
  if(window.__bfs3dAuto&&phase==='skate'&&run.z<9&&!shot)shoot(gx>0?-.75:.75,.25,.95);   // test hook
  if(phase==='skate'||phase==='shot'){
   if(phase==='skate'){const a=S.axis();if(wind){if(!S.touch){wind.side=a.x;if(a.y)wind.hi=a.y>0}else if(S.joy.on){wind.side=Math.abs(a.x)>.35?Math.sign(a.x):0;if(Math.abs(a.y)>.4)wind.hi=a.y>0}ring.visible=true;ring.position.set(wind.side*.62,wind.hi?.95:.22,.02);ring.material.color.set(covers(ring.position.x,ring.position.y)?'#f87171':'#4ade80')}else if(a.x)run.tx=clamp(run.tx+a.x*dt*5.2,-4.5,4.5);
    run.t+=dt;run.z-=run.spd*dt;const vx=clamp((run.tx-run.x)*6,-VX,VX);run.x+=vx*dt;
    if(Math.abs(vx)>3&&Math.random()<.6){const s=spray.find(q=>q.l<=0);if(s){s.l=.4;s.m.position.set(run.x,.05,run.z);s.v.set(-Math.sign(vx)*rand(1,3),rand(.5,1.5),rand(-.5,.5));s.m.visible=true}}
    if(run.z<2.4&&!shot){wind=null;chg.hide();ring.visible=false;phase='res';result('miss','NO SHOT','Out of ice. Shoot sooner')}}
   // skating: a real stride (the run cycle, slowed and crouched), leaning into turns and turning the shoulders a little, all eased
   const turn=clamp((run.tx-run.x)*.5,-1,1);if(phase!=='skate'){run.v=(run.v??run.spd)-.35*dt;run.z-=run.v*dt}
   const sw=skate(dt,phase==='skate'?1:.15,-turn);me.obj.position.set(run.x+sw*.05,0,Math.max(2.1,run.z));
   const lean=clamp((run.tx-run.x)*-.16,-.32,.32)-sw*.05;me.obj.rotation.z+=(lean-me.obj.rotation.z)*(1-Math.exp(-dt*9));
   if(stop_>0){}else me.obj.rotation.y+=((Math.PI+clamp((run.x-run.tx)*.22,-.45,.45))-me.obj.rotation.y)*(1-Math.exp(-dt*6));
   // the goalie: on his angle a step out of the net, sliding after the puck (a quick deke leaves him behind)
   // a sharp deke inside the hash marks makes him bite: he slides the way you faked for a moment, and has to recover
   const dvx=(run.tx-lastTx)/Math.max(.016,dt);lastTx=run.tx;
   if(!shot&&!bite&&run.z<8.5&&Math.abs(dvx)>(GK.patient?20:12)-D*3)bite={dir:Math.sign(dvx),t:0};
   if(bite){bite.t+=dt;if(bite.t>.45+(1-D)*.25)bite=null}
   if(!shot){const want=bite&&bite.t<.3?clamp(gx+bite.dir*.9,-1,1):clamp(run.x*(1.6/Math.max(2,run.z+1.6)),-.75,.75);gvx=clamp((want-gx)*GK.track*(bite?1.6:1),-GK.spd*.6,GK.spd*.6);gx+=gvx*dt;if(GK.patient)gDown=Math.max(0,gDown-dt*2);else if(run.z<6)gDown=Math.min(1,gDown+dt*GK.drop*3)}
   else{shot.t+=dt;if(shot.t>shot.react){gx+=clamp(clamp(shot.to.x,-1.1,1.1)-gx,-GK.spd*dt,GK.spd*dt);if(shot.to.y<.5)gDown=Math.min(1,gDown+dt*6)}
    const k=Math.min(1,shot.t/shot.T);
    flyPuck(dt);
    // the goalie is in front of the line: a save happens where the puck meets him, and it rebounds off him (it never passes through)
    if(!res&&!shot.chk&&puck.position.z<=.75){shot.chk=1;const x=shot.to.x,y=shot.to.y,ax=Math.abs(x);const inG=ax<GW/2-.04&&y<GH-.04;const c=inG?covers(x,y):null;
     if(c){shot.saveHere=c;if(c==='glove'){shot.F.v.set(0,0,0);puck.visible=false}else{shot.F.net=null;shot.F.off(new THREE.Vector3((Math.sign(x-gx)||1)*(c==='pad'?.75:.45),c==='pad'?.05:.18,1).normalize(),c==='pad'?.42:.22,.3)}}}
    if((k>=1||shot.saveHere)&&!res){const x=shot.to.x,y=shot.to.y,ax=Math.abs(x);const post=(Math.abs(ax-GW/2)<.06&&y<GH+.03)||(Math.abs(y-GH)<.05&&ax<GW/2);
     const inG=ax<GW/2-.04&&y<GH-.04;const c=shot.saveHere||(inG&&!post?covers(x,y):null);phase='res';
     if(post&&!shot.saveHere){streak_=0;S.combo(0);S.haptic([40,20,40]);SND.post();result('miss','POST!','Ping. So close')}
     else if(!inG){streak_=0;S.combo(0);SND.groan();result('miss','WIDE','Aim inside the posts')}
     else if(c){streak_=0;S.combo(0);S.haptic(70);S.grade(Math.abs(gvx)<.4?'HE WAS SET':'HE RECOVERED','bad',Math.abs(gvx)<.4?'Make him move first: fake one way':'Shoot to the side he came from');SND.thud();SND.groan();fans.cheer(.3);result('miss',c==='glove'?'GLOVE SAVE!':c==='pad'?'PAD SAVE!':c==='blocker'?'BLOCKER SAVE!':'SAVE!',c==='pad'?'Go high when he drops':'Make him move first')}
     else{goals++;{const top=y>.9&&ax>.55,five=y<.35&&Math.abs(x-gx)<.15,hi=y>.6;add_=10+(bite?10:0)+(top?5:0)+(five?5:0);sty+=add_;if(!EVT||!EVT.only||(EVT.only==='hi')===hi)cnt++;else add_=0}streak_=(streak_||0)+1;S.combo(streak_,streak_);S.haptic([30,30,70]);S.grade(bite?'DEKED HIM':y>.9&&ax>.55?'PICKED THE CORNER':'CLEAN FINISH',bite||y>.9?'perfect':'good',bite?'He bit on the fake':'');if(bite)S.tip('He bit on the deke');SND.horn();SND.cheer(1.3);fans.cheer(1);bulge={x,y,a:.05};S.confetti(new THREE.Vector3(x,y,-.6),150,['#dc2626','#1e3a8a','#ffffff']);S.slowmo(.35,.8);
      result('goal',y>.9&&ax>.55?'TOP SHELF!':y<.35&&Math.abs(x-gx)<.15?'FIVE HOLE!':Math.abs(gvx)>2?'DEKED HIM OUT!':'SCORES!',CL?'+20':STY?`+${add_}`:add_?'':EVT.only==='hi'?'A goal, but only high ones count':'A goal, but only low ones count')}}}}
  // the stop: both blades turned across his path, sitting back against it (about half a g), snow off the steel
  if(phase==='res'&&shot)flyPuck(dt);
  if(phase==='res'&&run){const v=run.v??(run.v=run.spd);if(!stop_){stop_=1;run.dir=run.x>gx?1:-1}stop_=Math.min(2,stop_+dt*3.4);const u=ease(stop_-1);run.v=Math.max(0,v-(1.2+5.2*u)*dt);run.z=Math.max(2.1,run.z-run.v*dt);if(run.z<=2.1)run.v=0;me.obj.position.set(run.x,0,run.z);me.obj.rotation.y=Math.PI+run.dir*1.2*u;const go_=clamp(run.v/3,0,1);me.obj.rotation.z+=(-run.dir*.30*go_*u-me.obj.rotation.z)*(1-Math.exp(-dt*10));
   if(!me.cel){const P=me.pose;P.LeftUpLeg=[.16,-1,.62];P.LeftLeg=[.05,-1,-.52];P.RightUpLeg=[-.16,-1,.50];P.RightLeg=[-.05,-1,-.46];P.Spine=[-run.dir*.10*go_,1,.42]}
   if(run.v>.6)for(let q=0;q<3;q++){const s=spray.find(q=>q.l<=0);if(!s)break;s.l=.45;s.m.position.set(run.x+rand(-.25,.25),.04,run.z-.12);s.v.set(rand(-.8,.8),rand(.8,2.2),-run.v*rand(.5,.9));s.m.visible=true}}
  if(fol>0)fol=Math.min(1,fol+dt*1.5);if(res==='goal'&&t-resT>.5){if(!me.cel){me.cel=1;me.rate=8;setPose(me,{...POSES.stand,hR:[-.42,1.95,.12],hL:[.36,1.92,.14],gR:.95,gL:.95},1)}}else me.cel=0;
  if(!me.cel)stickAt(dt,clamp((run.x-run.tx)*.5,-1,1));else{me.bones.RightHandMiddle1.getWorldPosition(top3);low3.set(-.62,2.9,.25).applyQuaternion(me.obj.quaternion).add(me.obj.position);toe3.set(1,0,0);layStick(stick,top3,low3,toe3)}
  // the goalie: square to the puck in a deep crouch, shuffling with him; down into the butterfly for a low one; and the near hand goes to the puck
  gk.obj.position.set(gx,0,.45);gk.obj.rotation.y=Math.atan2((shot?puck.position.x:run.x)-gx,Math.max(3,run.z))*.6;gk.obj.rotation.z+=(-clamp(gvx*.05,-.16,.16)-gk.obj.rotation.z)*(1-Math.exp(-dt*9));
  {const dn=gDown>.5;if(dn!==gk.dn){gk.dn=dn;gk.rate=dn?17:9;setPose(gk,dn?'splits':'goalie',1)}const Q=gk.pose,b=Math.sin(t*5+gx*14)*clamp(Math.abs(gvx),0,1);if(!dn){Q.LeftUpLeg=[.34+b*.12,-1,.74];Q.RightUpLeg=[-.34+b*.12,-1,.74]}
   const base=POSES[dn?'splits':'goalie'];Q.hL=[...base.hL];Q.hR=[...base.hR];
   if(shot&&shot.t>shot.react*.8){const u=ease(clamp((shot.t-shot.react*.8)/.16,0,1)),v=new THREE.Vector3(shot.to.x,clamp(shot.to.y,.1,1.45),.80);gk.obj.updateMatrixWorld(true);gk.obj.worldToLocal(v);const hi=v.y>.42;
    if(v.x>.06&&hi)Q.hL=Q.hL.map((a,k)=>lerp(a,[clamp(v.x,.15,.95),v.y,clamp(v.z,.2,.45)][k],u));else if(v.x<-.06&&hi)Q.hR=Q.hR.map((a,k)=>lerp(a,[clamp(v.x,-.9,-.15),v.y,clamp(v.z,.2,.45)][k],u))}
   gk.bones.RightHandMiddle1.getWorldPosition(top3);low3.set(dn?-.12:-.10,.05,dn?.62:.68);gk.obj.localToWorld(low3);toe3.set(1,0,.1).applyQuaternion(gk.obj.quaternion);const lift=Math.max(0,top3.y-1.0);low3.y+=lift*.8;layStick(gstick,top3,low3,toe3)}
  // the puck rides on the blade until the shot
  if(!shot&&wind&&swingK==='slap'){low3.set(.34,0,1.0);me.obj.localToWorld(low3);puck.position.lerp(low3.setY(.0125),1-Math.exp(-dt*18))}else if(!shot){puck.position.set(.13,0,.045).applyQuaternion(me.obj.quaternion).add(new THREE.Vector3().copy(stick.position).addScaledVector(new THREE.Vector3(0,-1,0).applyQuaternion(stick.quaternion),stick.L));puck.position.y=.0125}
  spray.forEach(s=>{if(s.l>0){s.l-=dt;s.v.y-=6*dt;s.m.position.addScaledVector(s.v,dt);s.m.material.opacity=s.l*1.6;if(s.l<=0)s.m.visible=false}});
  if(bulge){bulge.a*=Math.exp(-dt*5);const P=back.geometry.attributes.position;for(let k=0;k<P.count;k++){const x=back0[k*3],y=back0[k*3+1]+GH/2;P.setZ(k,-Math.exp(-((x-bulge.x)**2+(y-bulge.y)**2)/.15)*bulge.a)}P.needsUpdate=true}
  // the camera eases after the skater (frame-rate independent), and so does the point it looks at: no snapping on a deke
  if(run){const kp=1-Math.exp(-dt*(phase==='res'?1.2:4.5)),kl=1-Math.exp(-dt*3.5);camera.position.lerp(camAt(new THREE.Vector3()),kp);
   camLook.lerp(new THREE.Vector3(lerp(run.x,0,.7)+.2,.7,Math.min(run.z-6,-.5)),kl);camera.lookAt(camLook)}
  if(res&&t-resT>2){const m=res!=='goal';res=null;if(m)misses++;if(!S.again(m)){n++;took_.push(m?0:1)}if(MO==='sudden'?m:MO==='style'?misses>=3:n>=M){finish();return}
   if(MO==='sudden'){Object.assign(GK,mkG(GOALIES[(GOALIES.indexOf(G0)+n)%4],Math.min(1.1,D+n*.06)));GS=GK.size;S.call(GK.n.toUpperCase(),'gold',`In net: ${GK.d}`)}phase='skate';reset()}};
 S.windUp=(side,hi)=>{windUp(hi);if(wind){wind.side=side}};S.letFly=letFly;S.men={me,gk};S.puck=puck;S.state=()=>({phase,n,goals,res,run,gx,shot,v:chg.value});   // (read by the test scripts)
 const finish=()=>{phase='done';setTimeout(()=>GM.finish(CL?goals*20:val(),MO==='sudden'?`${GO(goals)} in a row before ${GK.n} stopped you.`:STY?`${goals} of ${n} scored.`:`${goals} of ${M} in the shootout against ${GK.n}${goals===M?'. Perfect.':'.'}${EVT&&EVT.only?` ${cnt} counted.`:''}`),900)};
 return {stop:()=>S.stop()}}
