// Penalty Shootout (soccer, 3D): swipe from the ball to the spot in the goal you want. A fast swipe hits it hard (too fast and it
// flies over), a curved swipe bends it. Every keeper is different (a guesser, a reactor, a wall, one who studies you) and he
// learns where you like to shoot. Five kicks, 20 points a goal. Real sizes: a goal 7.32 m by 2.44 m, the spot 11 m out.
import {THREE,stage,lvD,player,setPose,kicking,crowd,seatMat,turfMat,blades,nightSky,glare,soccerBall,netTexture,canvasTex,noise,SND,clamp,lerp,ease,rand} from './core.js';
import {choose,goalBar,weather} from './modes.js';
import {flight,goalNet} from './flight.js';
const GW=7.32,GH=2.44,SPOT=11,BR=.11;
const KEEPERS=[{n:'The Gambler',d:'guesses early and often',guess:.55,react:.34,spd:6.2,reach:.95},{n:'The Cat',d:'never guesses, reacts fast',guess:.08,react:.22,spd:7.6,reach:.95},
 {n:'The Wall',d:'huge reach, slow to move',guess:.2,react:.3,spd:5.6,reach:1.25},{n:'The Analyst',d:'studies where you shoot',guess:.3,react:.28,spd:6.8,reach:1.0,learn:1}];
const GO=v=>`${v} goal${v===1?'':'s'}`,SV=v=>`${v} save${v===1?'':'s'}`,DU=v=>['No win','A win','A win with two saves','A win with two saves, every kick scored'][clamp(v,0,3)];
// the career: kick (you shoot at a keeper, k picks him), save (you are the keeper), duel (a full shootout, best of five, then sudden death)
const EV=[
 {n:'Training ground',d:'Five kicks at a keeper who guesses early. Watch which way he leans.',lv:0,kind:'kick',k:0,m:5,g:[2,3,5]},
 {n:'Glove work',d:'Now you are in goal. Five shots, struck gently. Drag to where the ball is going and let go to dive.',lv:0,kind:'save',m:5,unit:SV,g:[1,2,4]},
 {n:'The Cat',d:'He never guesses. Corners, and hit them hard.',lv:.15,kind:'kick',k:1,m:5,g:[2,3,5]},
 {n:'Local derby',d:'A full shootout against the team across town. You take the kicks and make the saves.',lv:.15,kind:'duel',team:'Harbor Town',unit:DU,g:[1,2,3]},
 {n:'The Wall',d:'The longest arms in the league. High and tight to the post.',lv:.3,kind:'kick',k:2,m:6,g:[2,4,6]},
 {n:'Under siege',d:'Seven shots at your goal. Read the run-up.',lv:.3,kind:'save',m:7,unit:SV,g:[2,3,5]},
 {n:'Cup tie',d:'Win the shootout to stay in the cup.',lv:.35,kind:'duel',team:'Northgate United',unit:DU,g:[1,2,3]},
 {n:'The Analyst',d:'He has your last hundred penalties on video. Mix it up.',lv:.4,kind:'kick',k:3,m:7,g:[3,5,7]},
 {n:'Wet night',d:'Rain on the ball: the green is smaller and overhit shots fly.',lv:.5,kind:'kick',k:1,m:6,sky:'rain',g:[2,4,6]},
 {n:'Quarterfinal',d:'Harder shots, better keeper, one shootout.',lv:.55,kind:'duel',team:'Real Costera',unit:DU,g:[1,2,3]},
 {n:'Semifinal',d:'They have not lost a shootout in nine years.',lv:.68,kind:'duel',team:'FC Bergheim',unit:DU,g:[1,2,3]},
 {n:'The final',d:'Rain, floodlights and a trophy on a table by the tunnel.',lv:.8,kind:'duel',team:'Atletico Sol',sky:'rain',unit:DU,g:[1,2,3]}];
const CUP=['Harbor Town','Northgate United','Real Costera','Atletico Sol'];
function pitch(){return canvasTex(2048,2048,(c,w,h)=>{const s=w/60;      // 60 x 60 m: x -30..30, z -6..54
 for(let i=0;i<20;i++){c.fillStyle=i%2?'#3f6b2c':'#4b7a34';c.fillRect(0,i*h/20,w,h/20)}noise(c,w,h,.08,90000,'10,40,10');noise(c,w,h,.05,30000,'180,230,150');
 const X=m=>(m+30)*s,Z=m=>(m+6)*s;c.strokeStyle='rgba(255,255,255,.8)';c.lineWidth=s*.12;
 c.beginPath();c.moveTo(0,Z(0));c.lineTo(w,Z(0));c.stroke();c.strokeRect(X(-20.16),Z(0),40.32*s,16.5*s);c.strokeRect(X(-9.16),Z(0),18.32*s,5.5*s);
 c.beginPath();c.arc(X(0),Z(SPOT),9.15*s,Math.asin(5.5/9.15),Math.PI-Math.asin(5.5/9.15));c.stroke();c.fillStyle='rgba(255,255,255,.85)';c.beginPath();c.arc(X(0),Z(SPOT),s*.11,0,7);c.fill()},{})}
export async function start(el,done,hud,cfg){
 const S=await stage(el,{lens:{fall:.45,grade:[.99,1.01,1.0]},bg:'#050a18',bloom:.3,exposure:.98,fov:34,hfov:34,envI:.55,env:'night',ground:'#2c4a22'});const {scene,camera}=S;scene.fog=new THREE.Fog('#050a18',40,110);
 nightSky(scene,{haze:'#1a2743'});
 const field=new THREE.Mesh(new THREE.PlaneGeometry(60,60),turfMat(pitch()));field.rotation.x=-Math.PI/2;field.position.set(0,0,24);field.receiveShadow=true;scene.add(field);const gb=blades(scene,{color:'#4a7a32',light:1.25,r:5});gb.position.set(0,0,SPOT+.6);
 const out=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:'#2c4a22',roughness:1}));out.rotation.x=-Math.PI/2;out.position.y=-.02;scene.add(out);
 scene.add(new THREE.HemisphereLight('#a5c8ff','#173312',.45));
 const key=new THREE.DirectionalLight('#fff8e6',2.5);key.position.set(-12,26,22);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-14,right:14,top:14,bottom:-6,near:1,far:80});key.shadow.bias=-.0004;scene.add(key);
 const fill=new THREE.DirectionalLight('#c7d7ff',.7);fill.position.set(14,18,-10);scene.add(fill);
 // floodlight towers, the stands, the roof and its lights, the crowd
 const lampM=new THREE.MeshBasicMaterial({color:'#fffdf2'}),steel=new THREE.MeshStandardMaterial({color:'#374151',metalness:.7,roughness:.4});
 for(const [x,z] of [[-30,-14],[30,-14],[-34,30],[34,30]]){const m=new THREE.Mesh(new THREE.CylinderGeometry(.35,.5,34,8),steel);m.position.set(x,17,z);scene.add(m);const p=new THREE.Mesh(new THREE.BoxGeometry(6,3.2,.4),lampM);p.position.set(x,34.5,z);p.lookAt(0,0,10);scene.add(p);glare(scene,new THREE.Vector3(x*.98,34.5,z*.98),22,.55)}
 const tier=seatMat(70,'#1c3a78'),tier2=seatMat(50,'#1c3a78');const rows=[];
 for(let r=0;r<14;r++){const y=2.2+r*1.05,z=-15-r*1.25;const a=new THREE.Mesh(new THREE.BoxGeometry(70,1.05,1.25),tier);a.position.set(0,y-.5,z);scene.add(a);rows.push({n:128,at:t=>new THREE.Vector3(lerp(-33,33,t),y,z)});
  for(const sx of [-1,1]){const b=new THREE.Mesh(new THREE.BoxGeometry(50,1.05,1.25),tier2);b.rotation.y=-sx*Math.PI/2;b.position.set(sx*(30+r*1.25),y-.5,18);scene.add(b);rows.push({n:72,face:-sx*Math.PI/2,at:t=>new THREE.Vector3(sx*(30+r*1.25),y,lerp(-12,42,t))})}}
 const roofM=new THREE.MeshStandardMaterial({color:'#0b1020',roughness:.7,metalness:.4});const rf=new THREE.Mesh(new THREE.BoxGeometry(110,.6,22),roofM);rf.position.set(0,18.6,-26);rf.rotation.x=-.12;scene.add(rf);
 for(let i=-12;i<=12;i++){const l=new THREE.Mesh(new THREE.BoxGeometry(1.6,.25,.5),lampM);l.position.set(i*4.2,17.2,-15.6);scene.add(l)}
 const wall=new THREE.Mesh(new THREE.BoxGeometry(90,1.7,.4),new THREE.MeshStandardMaterial({color:'#111827',roughness:.8}));wall.position.set(0,.85,-14.6);scene.add(wall);
 const fans=crowd(scene,rows,{dim:.19,pal:['#1d4ed8','#f8fafc','#dc2626','#1d4ed8','#facc15','#111827','#1d4ed8','#ef4444']});
 const ledT=canvasTex(2048,64,(c,w,h)=>{c.fillStyle='#030712';c.fillRect(0,0,w,h);const g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,'#22d3ee');g.addColorStop(.5,'#ff4fd8');g.addColorStop(1,'#22d3ee');c.fillStyle='#e8edf5';c.font='italic 900 46px "Barlow Condensed",Impact,sans-serif';c.textBaseline='middle';c.fillText('BFS  ·  PENALTY SHOOTOUT  ·  BFS  ·  PENALTY SHOOTOUT  ·',0,h/2+2)});ledT.wrapS=THREE.RepeatWrapping;ledT.repeat.set(2,1);
 const led=new THREE.Mesh(new THREE.BoxGeometry(44,.9,.15),new THREE.MeshBasicMaterial({map:ledT}));led.position.set(0,.45,-6.5);scene.add(led);
 // the goal: posts, crossbar, and a net that bulges where the ball hits
 const postM=new THREE.MeshStandardMaterial({color:'#f8fafc',roughness:.25,metalness:.1});const pr=.06;
 const pL=new THREE.Mesh(new THREE.CylinderGeometry(pr,pr,GH,16),postM);pL.position.set(-GW/2,GH/2,0);const pR=pL.clone();pR.position.x=GW/2;const bar=new THREE.Mesh(new THREE.CylinderGeometry(pr,pr,GW+2*pr,16),postM);bar.rotation.z=Math.PI/2;bar.position.set(0,GH,0);
 [pL,pR,bar].forEach(m=>{m.castShadow=true;scene.add(m)});
 const nm=new THREE.MeshStandardMaterial({map:netTexture(15,5),alphaTest:.18,transparent:true,side:THREE.DoubleSide,roughness:.8});
 const back=new THREE.Mesh(new THREE.PlaneGeometry(GW,GH,24,10),nm);back.position.set(0,GH/2,-2);scene.add(back);const back0=Float32Array.from(back.geometry.attributes.position.array);
 const roof=new THREE.Mesh(new THREE.PlaneGeometry(GW,2),nm);roof.rotation.x=Math.PI/2;roof.position.set(0,GH,-1);scene.add(roof);
 for(const sx of [-1,1]){const sd=new THREE.Mesh(new THREE.PlaneGeometry(2,GH),nm);sd.rotation.y=Math.PI/2;sd.position.set(sx*GW/2,GH/2,-1);scene.add(sd)}
 let bulge=null;
 const ball=soccerBall(BR);scene.add(ball);S.ballIs=[ball,BR];
 let keeper=await player('keeper','#15803d','#0b0f19',1);scene.add(keeper.obj);keeper.play('idle');const kpos=new THREE.Vector3(0,0,.35);   // kpos: where the keeper is as far as the save is concerned
 const _kh=new THREE.Vector3(0,1.95,0),_kp=a=>[a.obj.position,a.obj.position.clone().add(_kh)];S.keep=()=>[].concat(_kp(kicker),_kp(keeper)).filter(Boolean);   // keep the players on screen
 let kicker=await player('soccer','#1d4ed8','#f8fafc',10,'BFS');scene.add(kicker.obj);let kk=kicking(kicker);
 const GM=await choose(S,{id:'pk',sport:'Soccer',title:'Penalty Shootout',how:['Step 1: drag anywhere to place the ring where you want to shoot, as slowly as you like. Let go to lock it in.','Step 2: hold anywhere to strike. Let go in the green: dead center is a PERFECT strike that goes exactly where you aimed. Too early is soft, too late flies.','Read the keeper: a guesser leans toward the side he will dive to, and crouches if he is going low. A keeper who stands square will wait and react, so hit the corners hard. Keepers also learn your favorite side.','Ring high plus a soft touch is a chip, deadly when the keeper goes early.'],keys:[['← → ↑ ↓','aim'],['Space','hold and let go to strike']],touch:'The STRIKE button does step 2, so your left thumb can keep aiming.',unit:GO,events:EV,
  up:[{k:'pow',n:'Shot power',d:'The ball gets there sooner, so the keeper has less time.'},{k:'plc',n:'Placement',d:'A wider green on the strike meter.'},{k:'glv',n:'Goalkeeping',d:'You dive faster and reach further.'}],
  modes:[{k:'cup',n:'Cup',d:'Four shootouts to lift the cup. You take your kicks and you go in goal.',unit:v=>v>=4?'Cup winner':`${v} round${v===1?'':'s'} won`,how:['In goal: drag to where you think the ball is going (the ring shows your gloves) and let go to dive. His run-up bends toward the side he will shoot. Dive before he strikes the ball and he will see it and go the other way.']},
   {k:'keep',n:'In goal',d:'Only saves. The shots get harder, and three goals against you end it.',unit:SV,how:['In goal: drag to where you think the ball is going (the ring shows your gloves) and let go to dive. His run-up bends toward the side he will shoot. Dive before he strikes the ball and he will see it and go the other way.']}],
  daily:r=>{const w=Math.floor(r()*3),k=Math.floor(r()*4);return w===0?{n:'Keeper of the day',d:'Seven shots at your goal.',lv:.35,kind:'save',m:7,unit:SV,g:[2,3,5]}:{n:KEEPERS[k].n,d:`Seven kicks. He ${KEEPERS[k].d.replace('huge reach, slow to move','has a huge reach but is slow to move')}.`,lv:.35,kind:'kick',k,m:7,g:[3,5,7]}}},cfg,c=>{S.stop();start(el,done,hud,c)},done);
 const LV=GM.lv,MO=GM.k,EVT=GM.ev,CL=MO==='classic',D=GM.D,NET=GM.on&&GM.on.duel||null,KIND=NET?'net':EVT?EVT.kind:MO==='cup'?'duel':MO==='keep'?'save':'kick',M=EVT&&EVT.m||5,goal=goalBar(S,GM,{unit:GO});
 const SKY=EVT&&EVT.sky,wx=weather(S,SKY);if(SKY){field.material.roughness=.42}
 let cupR=0,mine=[],theirs=[],saves=0,against=0,turn=KIND==='save'?'save':'kick',team=EVT&&EVT.team||CUP[0],D2=D;
 // your own keeper and their penalty taker, for the shots you have to save; and the stand at the far end, which only they face
 const A={kick:{keeper,kicker,kk}};if(KIND!=='kick'){const g=await player('keeper','#f97316','#0b0f19',1,'BFS'),t=await player('soccer','#b91c1c','#f8fafc',9);scene.add(g.obj,t.obj);A.save={keeper:g,kicker:t,kk:kicking(t)};g.play('idle');
  const far=[];for(let r=0;r<12;r++){const y=2.2+r*1.05,z=46+r*1.25,a=new THREE.Mesh(new THREE.BoxGeometry(70,1.05,1.25),tier);a.position.set(0,y-.5,z);scene.add(a);far.push({n:80,face:Math.PI,at:t=>new THREE.Vector3(lerp(-33,33,t),y,z)})}const f2=crowd(scene,far,{dim:.19,pal:['#b91c1c','#f8fafc','#b91c1c','#111827','#dc2626','#e5e7eb']});const u0=fans.update.bind(fans);fans.update=(t,dt)=>{u0(t,dt);f2.update(t,dt)};
  const r2=new THREE.Mesh(new THREE.BoxGeometry(110,.6,20),roofM);r2.position.set(0,17,56);scene.add(r2);for(let i=-12;i<=12;i++){const l=new THREE.Mesh(new THREE.BoxGeometry(1.6,.25,.5),lampM);l.position.set(i*4.2,16,46.4);scene.add(l)}}
 const cast=()=>{for(const q in A){A[q].keeper.obj.visible=A[q].kicker.obj.visible=q===turn}({keeper,kicker,kk}=A[turn])};cast();
 const K0=KEEPERS[EVT&&EVT.k!=null?EVT.k:Math.floor(GM.rnd()*KEEPERS.length)];
 // higher levels: the keeper reacts sooner, moves faster, reaches further and guesses more
 const K={...K0,react:K0.react-.04-D*.07,spd:K0.spd+.8+D*2.2,reach:K0.reach*(1.08+D*.12),guess:K0.guess+D*.12};
 let n=0,goals=0,phase='intro',shot=null,res=null,resT=0,hist=[],kp={dive:null},streak=0;const kicks_=[];
 const cnt=a=>a.filter(Boolean).length;
 const score_=()=>KIND==='save'?saves:KIND==='duel'?0:goals;
 const tick=()=>{if(NET){hud(`${cnt(mine)}-${cnt(theirs)}`);S.board({style:'fc',t:[{n:'You',v:cnt(mine),c:'#1d4ed8',k:mine},{n:NET.name,v:cnt(theirs),c:'#b91c1c',k:theirs}]});GM.say(cnt(mine));return}if(KIND==='duel'){hud(`${cnt(mine)}-${cnt(theirs)} v ${team}`);S.board({style:'fc',t:[{n:'BFS',v:cnt(mine),c:'#1d4ed8',k:mine},{n:team,v:cnt(theirs),c:'#b91c1c',k:theirs}]});return}
  if(KIND==='save'){hud(`${saves} saved`);S.board({style:'fc',t:[{n:'BFS',v:saves,c:'#f97316'}],c:[['Saves','hi'],MO==='keep'?`${3-against} goal${against===2?'':'s'} to give`:`Shot ${Math.min(n+1,M)}/${M}`]});goal(saves);return}
  hud(`Kick ${Math.min(n+1,M)}/${M} · ${CL?goals*20+' pts':GO(goals)}`);S.board({style:'fc',t:[{n:'BFS',v:goals,c:'#1d4ed8',k:kicks_,of:M}],c:[[`v ${K.n}`,'hi']]});goal(goals)};
 let joy=null;const reset=()=>{joy=null;if(turn==='save'){resetSave();return}nm.opacity=1;led.visible=true;cast();if(KIND!=='kick')S.lens(34,34);ball.position.set(0,BR,SPOT);ball.rotation.set(0,0,0);kk.ready(new THREE.Vector3(0,0,SPOT),Math.PI);
  kp={dive:null,plan:null};kpos.set(0,0,.35);keeper.obj.position.copy(kpos);keeper.up();keeper.obj.rotation.set(0,0,0);keeper.play('idle',.1);keeper.rate=12;setPose(keeper,'gkSet',1,true);
  if(!S.frameShot(new THREE.Vector3(-.97,0,SPOT+2.35),[new THREE.Vector3(-3.66,2.44,0),new THREE.Vector3(3.66,2.44,0),new THREE.Vector3(0,.2,0)],{side:camera.aspect<.9?1.15:.6,look:.6,hmin:camera.aspect<.9?2.3:1.5,hmax:3.4,dmin:2.5,dmax:17,wide:1.1,fovs:camera.aspect<.9?null:[16,19,22,26,30,34]})){camera.position.set(1.3,1.8,SPOT+5.4);camera.lookAt(-.1,1.45,0)}back.geometry.attributes.position.array.set(back0);back.geometry.attributes.position.needsUpdate=true;bulge=null;tick();const lean=hist.length>=2?hist.reduce((a,b)=>a+b,0)/hist.length:0;S.tip(Math.abs(lean)>.3&&!NET?`${K.n} has noticed you like the ${lean<0?'left':'right'}. Drag to aim, let go to lock it in`:'Drag to aim · let go to lock it in')};

 // their kick: he has picked his spot before he runs, and his run-up bends toward it. Dive before he strikes and he changes his mind
 let foe=null;const resetSave=()=>{cast();led.visible=false;nm.opacity=.45;ball.position.set(0,BR,SPOT);ball.rotation.set(0,0,0);const r=GM.rnd,hard=clamp(D2+(MO==='keep'?n*.045:0),0,1.1),sd=r()<.5?-1:1,mid=r()<.12;
  foe={x:mid?GM.rand(-.5,.5):sd*GM.rand(1.5,2.6+hard*.75),y:GM.rand(.25,.9+hard*1.2),T:lerp(1.12,.62,Math.min(1,hard))*(SKY?.97:1),off:r()<.07,t0:S.t+GM.rand(1.2,2.1),hard};if(foe.off)foe.x+=Math.sign(foe.x||1)*1.6;
  kk.ready(new THREE.Vector3(0,0,SPOT),Math.PI-clamp(foe.x/3.3,-1,1)*lerp(.34,.15,Math.min(1,hard)));kp={dive:null,plan:{guess:false,tell:0}};kpos.set(0,0,.35);keeper.obj.position.copy(kpos);keeper.up();keeper.obj.rotation.set(0,0,0);keeper.rate=12;setPose(keeper,'gkSet',1,true);aim.set(0,1.1);ring.visible=true;ring.position.set(0,1.1,.05);
  back.geometry.attributes.position.array.set(back0);back.geometry.attributes.position.needsUpdate=true;bulge=null;S._fov=null;S._look=null;S._box=null;S._dolly=0;const ph=camera.aspect<.9;S.lens(34,ph?43:34);camera.position.set(0,ph?5.2:2.7,ph?-10:-8.6);camera.lookAt(0,ph?.9:1.25,ph?SPOT*.35:SPOT*.6);out.material.color.set('#41692c');tick();S.pad&&S.pad('act',{label:'DIVE'});S.tip('Drag to where he is going · let go to dive as he strikes it')};
 const dive=()=>{if(turn!=='save'||kp.dive||phase!=='save'||NET&&!shot)return;const early=!shot||shot.t<-.16,d=Math.hypot(aim.x-kpos.x,(aim.y-.9)*.7),sp=5.6+GM.up('glv')*.45;ring.visible=false;S.tip('');diveTo(aim.x,aim.y,clamp(d/sp,.26,.75));kp.early=!NET&&early&&(!shot||shot.t<-.16);if(NET)netD=[aim.x,aim.y,clamp(d/sp,.26,.75),shot.t]};
 K.reachMe=1.02+GM.up('glv')*.045;
 if(KIND==='kick')reset();else setTimeout(()=>S.alive&&reset(),0);
 const hello=()=>NET?S.call(`YOU v ${NET.name.toUpperCase()}`,'gold','Five kicks each. You both kick, then you both keep goal'):S.call(KIND==='kick'?K.n.toUpperCase():KIND==='save'?'YOU ARE IN GOAL':team.toUpperCase(),'gold',KIND==='kick'?`In goal: ${K.d}`:KIND==='save'?`${MO==='keep'?'Three goals and it is over':M+' shots coming'}`:'Best of five, then sudden death. You kick first.');hello();setTimeout(()=>{if(NET){if(S.alive)nextNet();return}if(phase==='intro')phase=turn==='save'?'save':'aim'},1400);setTimeout(()=>SND.whistle(),300);
 // aiming: where the swipe ends, through the camera, onto the plane of the goal
 const ray=new THREE.Raycaster(),plane=new THREE.Plane(new THREE.Vector3(0,0,1),0),hit=new THREE.Vector3();
 const toGoal=p=>{ray.setFromCamera(new THREE.Vector2(p.x/p.w*2-1,-(p.y/p.h)*2+1),camera);return ray.ray.intersectPlane(plane,hit)?hit.clone():null};
  // online: every round both players strike, then each keeps goal against the other's shot on his own screen, and then each watches what
 // the other's keeper did with his. rn: the round; netD: the dive just made
 let rn=0,netD=null,netT=0,netF=null;const pack=a=>a.map(v=>(+v).toFixed(2)).join(',');
 const nextNet=()=>{const w=cnt(mine),l=cnt(theirs),k=mine.length,left=Math.max(0,5-k);if(w>l+left||l>w+left||(k>=5&&w!==l)||k>=12){finish();return}rn=k;turn='kick';shot=null;res=null;reset();phase='aim';if(k>=5&&w===l)S.call('SUDDEN DEATH','gold','');S.clock(24,()=>{if(phase==='aim'||phase==='aimdrag'||phase==='set')netShot(aim.x,aim.y,1.1,false)},'STRIKE')};
 const netShot=(tx,ty,T,chip)=>{S.clock(0);mode=null;chg.hide();ring.visible=false;dots.visible=false;phase='wait';netT=S.t;NET.shoot(rn,pack([tx,ty,T,chip?1:0]));S.tip(`Struck. Now for ${NET.name}'s kick`)};
 const netTick=t=>{if(phase!=='wait'&&phase!=='wait2')return;if(NET.left()){phase='done';S.call('THEY LEFT','gold','The game is yours');finish();return}
  if(phase==='wait'&&t-netT>.9){const q=NET.shot(rn);if(!q)return;const f=q.split(',').map(Number);turn='save';netD=null;kp.dive=null;resetSave();Object.assign(foe,{x:clamp(f[0]||0,-6,6),y:clamp(f[1]||0,0,5),T:clamp(f[2]||.9,.6,1.4),off:false,t0:t+1.5,chip:!!f[3]});kk.ready(new THREE.Vector3(0,0,SPOT),Math.PI-clamp(foe.x/3.3,-1,1)*.22);phase='save';S.call('YOUR SAVE','gold','Drag the gloves, let go to dive')}
  else if(phase==='wait2'){const q=NET.reply(rn);if(!q)return;const [r,x,y,d,at]=q.split(',').map(Number);netF={save:r===1,dive:d?[clamp(x,-3.6,3.6),clamp(y,0,2.4),clamp(d,.2,.9),clamp(at,-.6,1.5)]:null};const f=NET.mine(rn).split(',').map(Number);turn='kick';shot=null;res=null;reset();S.tip('');phase='run';aim.set(f[0],f[1]);launch(f[0],f[1],1,0,!!f[3]);shot.T=f[2];shot.net=netF}};
 const launch=(tx,ty,pw,curl,chip=false)=>{const T=chip?1.3:lerp(1.05,.48,clamp((pw-.25)/.8,0,1))*(1-GM.up('pow')*.03);const how=chip?'place':pw>.82?'drive':Math.abs(tx)>2.3&&pw>.45?'curl':pw>.5?'laces':'place';kk.go(how,chip?1.05:how==='place'?1.12:1.2);shot={tx,ty,T,pw,curl,chip,how,t:-kk.lead,launched:false};phase='run';if(turn==='kick')hist.push(Math.sign(tx)*(Math.abs(tx)>1?1:0));S.tip('')};
// controls, in two calm steps (like a console penalty): 1) drag anywhere to place the ring, as slowly as you like; let go and
// the aim is locked. 2) Hold anywhere to strike: the meter fills, let go in the green. Dead center of the green is a PERFECT
// strike that goes exactly where you aimed; the rest of the green is clean but a little less precise; short of it is soft
// (the keeper has longer); past it the ball rises. Move your finger while holding and you go back to aiming.
// With the ring high and a soft touch you can chip it, deadly against a keeper who goes early.
const ring=new THREE.Mesh(new THREE.RingGeometry(.2,.27,40),new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.95,depthTest:false}));ring.position.set(0,1.1,.05);ring.visible=false;ring.renderOrder=9;scene.add(ring);
const mark=new THREE.Mesh(new THREE.RingGeometry(.14,.2,32),new THREE.MeshBasicMaterial({color:'#facc15',transparent:true,opacity:.8,depthTest:false,side:THREE.DoubleSide}));mark.renderOrder=9;mark.visible=false;scene.add(mark);ring.material.side=THREE.DoubleSide;   // at the easier levels: where their shot is heading
const dotM=new THREE.PointsMaterial({color:'#ffffff',size:.07,transparent:true,opacity:.8,depthWrite:false});const dotP=new Float32Array(30*3);const dots=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(dotP,3)),dotM);dots.frustumCulled=false;dots.visible=false;scene.add(dots);
const EZ=D<.15?.025:0,GZ=[.76+D*.03-GM.up('plc')*.008+(SKY?.012:0)-EZ,.9-D*.05+GM.up('plc')*.006-(SKY?.012:0)+EZ],PF=.028*(D<.15?1.35:1)*(1-D*.4)*(1+GM.up('plc')*.1);const chg=S.charge({fill:.85-D*.15,label:'STRIKE'});chg.zones([[0,.32,'amber'],[GZ[0],GZ[1],'green'],[1.0,1.15,'red']]);
let aim=new THREE.Vector2(0,1.1),aim0=null,sw0=null,mode=null,held=0;
const drawPath=()=>{const show=D<.5;dots.visible=show&&(phase==='set'||phase==='aimdrag');if(!dots.visible)return;
 flight('soccer',new THREE.Vector3(0,BR,SPOT)).aim(new THREE.Vector3(aim.x,aim.y,0),.72).path(.72,30).forEach((q,i)=>dotP.set([q.x,q.y,q.z],i*3));dots.geometry.attributes.position.needsUpdate=true;
 dotM.color.set(Math.abs(aim.x)>GW/2-.35&&aim.y>1.4?'#4ade80':'#ffffff')};
S.act={down:()=>{if(turn==='save'){dive();return}if((phase!=='aim'&&phase!=='set'&&phase!=='aimdrag')||mode==='charge')return;sw0=null;phase='set';ring.visible=true;mode='charge';chg.start()},up:()=>{if(mode==='charge'&&!sw0)strike()}};S.pads([{a:'act',label:'STRIKE'}]);S.stick(true,1);
S.onDown=p=>{if(turn==='save'){if(phase==='save'&&!kp.dive){sw0=p;aim0=aim.clone()}return}if(mode==='charge'||phase!=='aim'&&phase!=='set')return;sw0=p;aim0=aim.clone();ring.visible=true;
 if(phase==='aim'){phase='aimdrag';mode='aim'}else{mode='charge';chg.start()}};
S.onMove=p=>{if(!sw0)return;const dx=p.x-sw0.x,dy=p.y-sw0.y;if(turn==='save'){aim.set(clamp(aim0.x-dx/Math.min(p.w,p.h*1.2)*GW*1.5,-GW/2+.12,GW/2-.12),clamp(aim0.y-dy/p.h*GH*2.6,.15,GH-.1));return}
 if(mode==='charge'&&Math.hypot(dx,dy)>16){chg.hide();mode='aim';phase='aimdrag';sw0=p;aim0=aim.clone();return}   // moving means re-aiming
 if(mode==='aim'){aim.set(clamp(aim0.x+dx/p.w*GW*1.1,-GW/2+.12,GW/2-.12),clamp(aim0.y-dy/p.h*GH*2.1,.15,GH-.12));drawPath()}};
S.onUp=(p,path)=>{if(!sw0)return;const s0=sw0;sw0=null;if(turn==='save'){if(!S.touch||Math.hypot(p.x-s0.x,p.y-s0.y)>14)dive();return}
 if(mode==='aim'){mode=null;phase='set';drawPath();S.tip('Hold anywhere to strike · let go in the green');return}
 if(mode==='charge')strike()};
// the reticle on the spot you picked closes as the power comes up and is smallest at the perfect strike
const RP=new THREE.Vector3(),MID=(GZ[0]+GZ[1])/2;S.reticle(()=>turn==='kick'&&(phase==='set'||phase==='aimdrag')?{p:RP.set(ring.position.x,ring.position.y,.05),u:chg.on?Math.abs(chg.value-MID)/MID:.62+.12*Math.sin(S.t*3)}:null,{g:.11});
const strike=()=>{mode=null;const v=chg.stop();dots.visible=false;ring.visible=false;
 const mid=MID,perfect=Math.abs(v-mid)<PF,good=v>=GZ[0]&&v<=GZ[1],over=v>GZ[1],chip=v<.32&&aim.y>1.15;
 S.read([['Timing',chip?'Chip':perfect?'Perfect':good?'Clean':over?'Too hard':'Too soft',perfect||good?'good':chip?'ok':'bad'],['Power',`${Math.round(Math.min(v,1.15)*100)}%`],['Placement',Math.abs(aim.x)>GW/2-.6?(aim.y>1.4?'Top corner':'Bottom corner'):Math.abs(aim.x)>1.2?'Side':'Middle',Math.abs(aim.x)>GW/2-.6?'good':Math.abs(aim.x)>1.2?'ok':'bad']],{title:'Strike',bar:(v-mid)/.3,lo:'Soft',hi:'Hard'});
 // where it actually goes, with no dice: a green strike goes exactly where you aimed; soft drifts in toward the keeper
 // (by how soft it was); overhit rises and drifts wide (by how much too hard)
 let tx=aim.x,ty=aim.y;if(!perfect&&!good&&!over&&!chip){const k=clamp((GZ[0]-v)/GZ[0],0,1);tx=aim.x*(1-.35*k);ty=aim.y-(aim.y-.6)*.4*k}
 if(over){ty+=(v-GZ[1])*4.2;tx+=(tx>=0?1:-1)*(v-GZ[1])*.8}
 const pw=chip?.4:perfect?1.12:good?1.04:over?1.15:lerp(.5,.9,v/GZ[0]);
 if(chip)S.grade('CHIP','ok','Soft and high');else if(perfect)S.grade('PERFECT STRIKE','perfect','Right where you aimed');else if(good)S.grade('CLEAN STRIKE','good');
 else if(over)S.grade(v>1.06?'SKIED IT':'TOO MUCH POWER','bad','Let go a touch earlier');else S.grade('TOO SOFT','ok','Hold a little longer');
 if(NET){netShot(tx,ty,chip?1.3:perfect?.76:good?.84:over?.82:lerp(1.15,.9,clamp(v/GZ[0],0,1)),chip);return}
 launch(tx,ty,pw,0,chip)};
 // the keeper's plan for this kick: guess a side early, or wait and react
 // every keeper reads your habits a little (more at higher levels); The Analyst reads them a lot
 const LF=K.learn?1:.25+D*.5;
 // the keeper's plan for this kick: commit early to a side (most real keepers must), or wait and react. When he commits he
 // reads the kicker's body: he picks the right side more often at higher levels, and more often still when you keep going to
 // the same side (every keeper learns a little, The Analyst a lot).
 // the keeper's plan is made BEFORE the kick, and he gives it away: a guesser leans and shifts his weight toward the side he
 // will dive to (watch his hips while you aim). Bluffers (more at higher levels, The Gambler most) lean one way and go the other;
 // waiters stand square and react instead. Every keeper learns your favourite side (The Analyst most), so mix it up.
 // Nothing here is a coin flip on where YOU shot: beat his plan with what you see, then strike it clean.
 const decide=()=>{const learnt=hist.length?hist.reduce((a,b)=>a+b,0)/hist.length:0;
  const guess=Math.random()<clamp(K.guess+.2+n*.05+Math.abs(learnt)*.35*LF,0,.92);
  if(!guess)return {guess:false,tell:0};
  const fav=Math.abs(learnt)>.2&&Math.random()<.45+Math.abs(learnt)*.45*LF?Math.sign(learnt):(Math.random()<.5?-1:1);
  const bluff=false;   // keepers never fake: what you read is what he does
  return {guess:true,side:fav,high:Math.random()<.45,tell:bluff?-fav:fav,bluff}};
 const plan=()=>{const P=kp.plan;if(!P||!P.guess)return null;const s_=P.side;
  return {x:s_*rand(1.9,3.0),y:P.high?rand(1.35,1.9):rand(.35,.9)}};
 // a goal: he leaps with both fists up, wheels away with his arms out, or runs off and slides on his knees
 const WING={hR:[-.80,1.42,-.06],hL:[.80,1.42,-.06],eR:[-.4,-1,-.4],eL:[.4,-1,-.4],gR:.05,gL:.05,Head:[0,1,.1],ground:false},KNEE={Spine:[0,1,-.28],Head:[0,1,-.25],hR:[-.62,1.62,.18],hL:[.62,1.62,.18],eR:[-1,-.6,-.2],eL:[1,-.6,-.2],gR:.9,gL:.9,RightUpLeg:[-.16,-1,.35],RightLeg:[-.02,-.10,-1],LeftUpLeg:[.16,-1,.35],LeftLeg:[.02,-.10,-1]};
 const celebrate=dt=>{const J=joy,o=kicker.obj;J.t+=dt;if(!J.w)return;const v=J.w===2&&J.t>.75?Math.max(0,4.2-(J.t-.75)*4.4):Math.min(4.4,J.t*7);o.rotation.y=J.y+clamp(J.t*2.2,0,1.5)*(shot&&shot.tx<0?-1:1);o.position.x+=Math.sin(o.rotation.y)*v*dt;o.position.z+=Math.cos(o.rotation.y)*v*dt;
  if(J.w===2&&J.t>.75){if(!J.k){J.k=1;kicker.moveOut(.15);kicker.rate=12;setPose(kicker,KNEE,1)}return}if(!J.r){J.r=1;kicker.rate=9;setPose(kicker,WING,1);kicker.play('idle')}kicker.gait('run5',Math.max(1.5,v),{skip:'arms'})};
 const diveTo=(x,y,dur)=>{keeper.tdrop=0;kp.dive={x0:kpos.x,tx:x,x:clamp(x,-3.3,3.3),y:clamp(y,0,2.1),t:0,dur}};
 // the keeper's body: a capsule from his hips to his hands when he dives, from his feet to his raised hands when he stands
 const segD=(px,py,ax,ay,bx,by)=>{const vx=bx-ax,vy=by-ay,l=vx*vx+vy*vy||1;const u=clamp(((px-ax)*vx+(py-ay)*vy)/l,0,1);return Math.hypot(px-ax-u*vx,py-ay-u*vy)};
 const keeperCovers=(x,y)=>{const o=kpos,rc=turn==='save'?K.reachMe:K.reach,R=.32*rc;
  // a chip beats a keeper who has already gone; one who stood his ground plucks it out of the air
  if(shot&&shot.chip)return kp.dive?(shot.g?false:Math.abs(x-o.x)<.5):Math.abs(x-o.x)<1.7;
  if(!kp.dive)return segD(x,y,o.x,0,o.x,2.25*rc)<R+.15;
  const d=kp.dive,k=clamp(d.t/d.dur,0,1),dir=new THREE.Vector2(d.x-d.x0,d.y-.9+.001).normalize();const hx=o.x,hy=o.y+.9;
  const L=lerp(.6,1.25,k)*rc;return segD(x,y,hx-dir.x*.7,hy-dir.y*.7,hx+dir.x*L,hy+dir.y*L)<R+.12};
 S.focus=()=>turn==='save'?SPOT+camera.position.length()+4:camera.position.z+2.5;
 S.onFrame=(dt,t)=>{wx.tick(dt);if(NET){netTick(t);if(shot&&shot.net&&shot.net.dive&&!kp.dive&&shot.t>=shot.net.dive[3])diveTo(...shot.net.dive.slice(0,3))}keeper.look=ball.position;keeper.update(dt);kicker.update(dt);if(turn==='save'){const a=S.axis();if(!kp.dive&&(a.x||a.y))aim.set(clamp(aim.x-a.x*dt*5.2,-GW/2+.12,GW/2-.12),clamp(aim.y+a.y*dt*3,.15,GH-.1));
   if(phase==='save'&&!shot&&foe&&t>foe.t0&&!S.ui.querySelector('.a3call.show.gold')){launch(foe.x,foe.y,.9,0,!!foe.chip);shot.T=foe.T;phase='save'}
   if(kp.early&&shot&&!shot.launched&&!shot.flip){shot.flip=1;if(Math.abs(aim.x)>.8&&Math.sign(aim.x)===Math.sign(shot.tx))shot.tx=-shot.tx*.95}
   if(window.__bfs3dAuto&&shot&&shot.launched&&!kp.dive){aim.set(clamp(shot.tx,-3.4,3.4),clamp(shot.ty,.15,2.2));dive()}}
  else{const a=S.axis();if((a.x||a.y)&&mode!=='charge'&&(phase==='aim'||phase==='set')){if(phase==='aim'){phase='set';S.tip((S.touch?'Hold STRIKE':'Hold space')+' · let go in the green')}aim.set(clamp(aim.x+a.x*dt*2.9,-GW/2+.12,GW/2-.12),clamp(aim.y+a.y*dt*1.7,.15,GH-.12));drawPath()}}
  fans.update(t,dt);ledT.offset.x=(t*.04)%1;ring.position.x=lerp(ring.position.x,aim.x,Math.min(1,dt*16));ring.position.y=lerp(ring.position.y,aim.y,Math.min(1,dt*16));if(turn==='save'&&!kp.dive&&phase==='save'||phase==='set'||phase==='aimdrag'){ring.visible=turn==='save';ring.material.opacity=.7+.3*Math.sin(t*6)}
  if(window.__bfs3dAuto&&NET&&phase==='aim')netShot((rn%2?1:-1)*2.6,1.5,.84,false);
  if(window.__bfs3dAuto&&!NET&&phase==='aim'&&!shot)launch((n%2?1:-1)*2.9,1.9,.9,0);   // test hook
  if(turn==='kick'&&!NET&&!kp.plan&&!shot&&phase!=='done')kp.plan=decide();   // his plan for this kick (made fresh after every reset)
  if(!shot||!shot.launched){if(!kp.dive){const P=kp.plan,tl=P&&P.guess?P.tell*(.32-D*.12):0;      // the tell: weight shifted toward his side
    const low=P&&P.guess&&!P.high;kpos.x=lerp(kpos.x,Math.sin(t*1.7)*(P&&P.guess?.12:.25)+tl,Math.min(1,dt*3));keeper.obj.position.x=kpos.x;keeper.obj.rotation.z=lerp(keeper.obj.rotation.z,-tl*.35,Math.min(1,dt*3));
    // on his toes: he rocks from foot to foot and bounces; crouched deeper when he means to go low
    const b=Math.sin(t*6.5),q=keeper.pose,dp=low?.24:0;q.LeftUpLeg=[.30+tl*.3,-1,.52+dp+b*.05];q.RightUpLeg=[-.30+tl*.3,-1,.52+dp-b*.05];q.LeftLeg=[.06,-1,-.42-dp-b*.05];q.RightLeg=[-.06,-1,-.42-dp+b*.05];q.Spine=[tl*.5,1,.30+dp*.6];q.hR=[-.46,.98-dp*.7+b*.03,.40];q.hL=[.46,.98-dp*.7-b*.03,.40]}}
  if(shot){shot.t+=dt;
   kk.at(shot.t);
   if(!shot.launched){
    if(shot.t>=0){shot.launched=true;SND.kick();shot.F=goalNet(flight('soccer',ball.position),{w:GW,h:GH,depth:1.95,slope:.3});
     // the spin each strike puts on it: a side foot bends it, the laces dip it, a chip has backspin, a driven one hardly turns
     const sg=Math.sign(shot.tx)||1;shot.F.aim(new THREE.Vector3(shot.tx,shot.ty,0),shot.T,new THREE.Vector3(shot.chip?22:shot.how==='laces'?-26:shot.how==='drive'?-5:0,shot.curl*60+(shot.how==='curl'?-sg*38:shot.how==='place'?16:3),0));
     const g=turn==='kick'&&!NET?plan():null;shot.g=g;if(turn==='save'){if(D2<.5&&!kp.dive){mark.visible=true;mark.position.set(shot.tx,shot.ty,.06)}}else if(g)diveTo(g.x,g.y,.55);else if(!NET)shot.react=K.react+(Math.abs(shot.curl)>.4?.06:0)-n*.012}}
   else{
    const k=clamp(shot.t/shot.T,0,1.4),u=Math.min(k,1);
    const F=shot.F,vy=F.step(dt);if(vy>1.2)SND.tone(90,.04,.12*Math.min(1,vy/5));F.turn(ball,dt);const {x,y,z}=F.p;ball.position.copy(F.p);if(F.rang&&!shot.rang){shot.rang=1;if(res&&res!=='post')SND.post()}if(F.held>.002&&res==='goal')bulge={x:F.p.x,y:F.p.y,a:F.held};
    // the keeper stands in front of the line: a save happens where the ball meets his body, and it deflects off him there
    if(!res&&!shot.kchk&&z<=kpos.z+.25){shot.kchk=1;if(Math.abs(shot.tx)<GW/2-BR&&shot.ty<GH-BR&&shot.ty>0&&(shot.net?shot.net.save:keeperCovers(x,y)))shot.saveHere=1}
    if(!kp.dive&&shot.react!=null&&shot.t>shot.react){const kx0=kpos.x,lead=clamp((shot.T-shot.t)*K.spd*.55,0,4);diveTo(clamp(shot.tx,kx0-lead,kx0+lead),shot.ty,Math.max(.25,shot.T-shot.t))}
    // the ball reaches the goal line: post, bar, keeper, goal or miss
    if((k>=1||shot.saveHere)&&!res){const inG=Math.abs(shot.tx)<GW/2-BR&&shot.ty<GH-BR&&shot.ty>0;const post=Math.abs(Math.abs(shot.tx)-GW/2)<BR+.06&&shot.ty<GH+.06||Math.abs(shot.ty-GH)<BR+.06&&Math.abs(shot.tx)<GW/2+.06;
     const saved=shot.saveHere||(inG&&!post&&(shot.net?shot.net.save:keeperCovers(shot.tx,shot.ty)));
     res=shot.saveHere?'save':post?'post':!inG?(shot.ty>=GH?'over':'wide'):saved?'save':'goal';resT=t;
     if(res==='save'){const h=keeper.bones.LeftHandMiddle1.getWorldPosition(new THREE.Vector3()).lerp(keeper.bones.RightHandMiddle1.getWorldPosition(new THREE.Vector3()),.5),n_=new THREE.Vector3((Math.sign(shot.tx-kpos.x)||1)*.55,clamp(F.p.y-h.y,-.2,.5)+.25,.9).normalize();F.off(n_,.28,.35);F.net=null}else if(res==='over'||res==='wide')F.net=null;
     mark.visible=false;if(turn==='save'){if(res==='save'){saves++;SND.thud();SND.cheer(1.2);fans.cheer(1);S.haptic([40,30,60]);S.call('SAVED!','good',Math.abs(shot.tx)>2.4?'Full stretch':'');S.shake(.05);S.slowmo(.3,.6)}else if(res==='goal'){against++;SND.groan();S.haptic(80);bulge={x:shot.tx,y:shot.ty,a:.02};S.call('GOAL','bad',shot.flip&&kp.early?'You went early and he saw it':!kp.dive?'You never moved':Math.sign(aim.x)!==Math.sign(shot.tx)&&Math.abs(shot.tx)>.8?'Wrong way. Watch how his run-up bends':'Right idea, a touch late')}else{SND.groan();S.call(res==='post'?'OFF THE POST':'THEY MISSED','good','Lucky escape')}tick()}
     else{if(res==='goal'){goals++;streak++;S.combo(streak,streak);S.haptic([30,30,60]);const corner=Math.abs(shot.tx)>2.6&&shot.ty>1.6;if(shot.chip){SND.cheer(1.4);fans.cheer(1);S.call('THE CHIP!','gold','Cheeky. He went early');S.confetti(new THREE.Vector3(shot.tx,shot.ty,-.5),150);S.slowmo(.3,.8);bulge={x:shot.tx,y:shot.ty,a:.02}}else{SND.cheer(1.2);fans.cheer(1);S.call(corner?'TOP BINS!':'GOAL!','good',corner?'Unstoppable':shot.g&&Math.sign(shot.g.x)!==Math.sign(shot.tx)?'Sent him the wrong way':'');S.confetti(new THREE.Vector3(shot.tx,shot.ty,-.5),150);S.slowmo(.3,.8);bulge={x:shot.tx,y:shot.ty,a:.02}}}
     else if(res==='save'){streak=0;S.combo(0);S.haptic(80);SND.groan();SND.thud();fans.cheer(.4);S.call('SAVED!','bad',NET?`${NET.name} got to it`:shot.g?(kp.plan&&kp.plan.bluff?'He leaned one way and went the other':`He guessed ${Math.sign(shot.g.x)<0?'left':'right'}. Watch his hips`):(Math.abs(shot.tx)>2.2?'He waited and got there. Strike it harder, at the top of the green':'He waited and reacted. Go closer to the corners'));S.shake(.06)}
     else if(res==='post'){streak=0;S.combo(0);S.haptic([40,20,40]);SND.post();SND.groan();S.call('OFF THE POST!','bad','So close')}
     else{streak=0;S.combo(0);SND.groan();S.call(res==='over'?'OVER THE BAR':'WIDE','bad',res==='over'?'Let go a touch earlier':'Aim inside the posts')}tick()}}
    if(res&&!shot.mood&&kk.done&&t-resT>.35){shot.mood=1;kicker.rate=7;const w=res==='goal'?(shot.chip?2:Math.floor(Math.abs(shot.tx*7+shot.ty*13))%3):-1;joy=w<0?null:{w,t:0,y:kicker.obj.rotation.y};if(w===0){setPose(kicker,{hR:[-.30,1.98,.14],hL:[.30,1.98,.14],eR:[-1,-.1,-.2],eL:[1,-.1,-.2],gR:.95,gL:.95,ground:false},1);kicker.move('leap',{at:-.55,rate:1.1,root:0,skip:'arms',fade:.2})}else if(w<0)setPose(kicker,'despair',1)}
    if(joy)celebrate(dt)
    if(res&&t-resT>1.9){const m=res!=='goal';if(!S.alive)return;after(m)}}}
  // the dive
  // d.x is how far he gets (the save is judged on that); his hands go to where the ball will be, and his body follows them:
  // a step to load, the push, stretched out flat in the air, then down on his side and a slide on the grass
  if(kp.dive&&keeper.rag)kp.dive.t+=dt;else if(kp.dive){const d=kp.dive;d.t+=dt;if(d.t>d.dur+.03&&Math.abs(d.x-d.x0)>.8){keeper.fallDown({mass:84,brace:.25,tone:.5,mu:.55});}else{const k=ease(clamp(d.t/d.dur,0,1));kpos.x=lerp(d.x0,d.x,k);kpos.y=Math.sin(k*Math.PI)*(d.y*.55)+(d.y>1.2?k*.3:0);keeper.rate=20;
   const side=Math.sign(d.x-d.x0||1),far=Math.abs(d.x-d.x0)>.8,P=keeper.pose,O=keeper.obj;
   if(far){keeper.ground=false;const load=clamp(d.t/(d.dur*.28),0,1),u=ease(clamp((d.t-d.dur*.16)/(d.dur*.84),0,1)),air=Math.max(0,d.t-d.dur),fall=ease(clamp(air/.34,0,1));
    const a0=lerp(1.42,.78,clamp((d.y-.3)/1.6,0,1)),a=lerp(lerp(.12*load,a0,u),1.5,fall),hx=d.x-side*Math.sin(a0)*1.02,hy=Math.max(.24,d.y-Math.cos(a0)*1.02);   // the hips, one arm-and-trunk short of the ball
    const px=lerp(d.x0,hx,u)+side*.35*(1-Math.exp(-air*3))*clamp(air*4,0,1),py=lerp(lerp(.93-.13*Math.sin(load*Math.PI),hy,u),.21,fall*fall);
    O.rotation.z=-side*a;O.position.set(px-side*Math.sin(a)*.97,py-Math.cos(a)*.97,.35+.12*u);
    const near=side>0?['Left','L']:['Right','R'],top=side>0?['Right','R']:['Left','L'],sx=side;
    P[near[0]+'UpLeg']=[sx*.10,-1,.10+.25*(1-u)];P[near[0]+'Leg']=[0,-1,-.12-.3*(1-u)];P[top[0]+'UpLeg']=[-sx*.10,-.75,.30+.45*u];P[top[0]+'Leg']=[0,-1,-.55*u-.15];P.Spine=[sx*.05,1,.08];
    const ty=lerp(1.35,1.98,u);P.hR=[-.11,ty,.30-.12*u];P.hL=[.11,ty,.30-.12*u];P.eR=[-1,-.2,.2];P.eL=[1,-.2,.2];P.upR=[-.3,.1,-1];P.upL=[.3,.1,-1];keeper.tw=1}
   else{const h=clamp(d.y,.12,2.15);O.position.x=kpos.x;O.position.y=d.y>1.9?Math.sin(k*Math.PI)*.22:0;O.rotation.z=0;const lx=clamp(d.tx-kpos.x,-.7,.7);P.hR=[lx-.10,lerp(.98,h,k),.42];P.hL=[lx+.10,lerp(.98,h,k),.42];const c=clamp((1.0-h)/.9,0,1)*k;P.Spine=[lx*.4,1,.30+c*.9];for(const [n,q] of [['Left',1],['Right',-1]]){P[n+'UpLeg']=[q*.32,-1,.5+c*.9];P[n+'Leg']=[q*.05,-1,-.42-c*.8]}}}}
  else keeper.ground=true;
  if(bulge){bulge.a*=Math.exp(-dt*5);if(bulge.a<.001)bulge.a=0;const P=back.geometry.attributes.position;for(let i=0;i<P.count;i++){const x=back0[i*3],y=back0[i*3+1]+GH/2;const f=Math.exp(-((x-bulge.x)**2+(y-bulge.y)**2)/.5);P.setZ(i,-f*bulge.a*1.15)}P.needsUpdate=true}
  if(turn==='kick'&&shot&&shot.launched){camera.position.x=lerp(camera.position.x,camera.position.x*.75,dt*1.1);camera.position.z=lerp(camera.position.z,Math.max(SPOT+2.2,camera.position.z-1.2),dt*1.2);camera.lookAt(S._look||new THREE.Vector3(-.1,1.45,0))}};
 S.launch=launch; S.state=()=>({phase,n,goals,plan:kp.plan,aim,res,turn,saves,mine,theirs,shot,foe});   // (read by the test scripts)
 // what comes next: another kick, their turn, the next round of the cup, or the end
 const decided=()=>{const a=cnt(mine),b=cnt(theirs),x=mine.length,y=theirs.length;if(x<=5&&y<=5&&(x<5||y<5))return a>b+(5-y)||b>a+(5-x);return x===y&&a!==b};
 let won=0;const after=m=>{const was=turn;if(NET){const r=res;shot=null;res=null;if(was==='save'){theirs.push(r==='goal');NET.answer(rn,pack([r==='save'?1:0,...(netD||[0,0,0,0])]));tick();turn='kick';phase='wait2';S.tip(`Now your kick: waiting for ${NET.name}'s keeper`)}else{mine.push(!m);tick();nextNet()}return}shot=null;res=null;if(KIND==='duel'){(was==='kick'?mine:theirs).push(!m);tick();
   if(decided()){const w=cnt(mine)>cnt(theirs);if(MO==='cup'&&w&&cupR<3){cupR++;S.call('YOU GO THROUGH','gold',`Next: ${CUP[cupR]}`);SND.cheer(1.4);fans.cheer(1);S.confetti(new THREE.Vector3(0,2,4),160);mine=[];theirs=[];saves=0;team=CUP[cupR];D2=Math.min(1.05,D+cupR*.14);K.react=Math.max(.14,K.react-.02);K.spd+=.35;turn='kick';phase='intro';setTimeout(()=>{if(S.alive){reset();phase='aim'}},1700);return}
    won=w?1:0;finish();return}
   turn=was==='kick'?'save':'kick';phase=turn==='save'?'save':'aim';reset();return}
  if(!S.again(m)||KIND==='save'){n++;kicks_.push(m?0:1)}if(KIND==='save'?(MO==='keep'?against>=3:n>=M):n>=M){finish();return}phase=turn==='save'?'save':'aim';reset()};
 const finish=()=>{phase='done';setPose(kicker,(turn==='kick'?goals>=M*.8:false)?'celebrate':'stand',1);setTimeout(()=>{const a=cnt(mine),b=cnt(theirs);
  if(NET){GM.finish(a,`${a>b?'You won':a<b?'You lost':'All square'} ${a}-${b} on penalties.`);return}
  if(KIND==='duel'){const line=`${won?'You beat':'You lost to'} ${team} ${a}-${b} on penalties.`;if(MO==='cup'){GM.finish(cupR+won,won?`You won the cup. ${line}`:line)}else GM.finish(won?1+(saves>1?1:0)+(saves>1&&mine.every(Boolean)?1:0):0,line);return}
  if(KIND==='save'){GM.finish(saves,MO==='keep'?`${saves} of ${n} shots saved before the third goal.`:`${saves} of ${M} shots saved.`);return}
  GM.finish(CL?goals*20:goals,`${goals} of ${M} penalties against ${K.n}${goals===M?'. Perfect.':'.'}`)},1300)};
 return {stop:()=>S.stop()}}
