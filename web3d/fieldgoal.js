// Field Goal Challenge (football, 3D): eight kicks from 25 to 60 yards, from the hashes and the middle, into a wind you can read off
// the ribbons on the uprights. Swipe from the ball toward the posts: where you swipe aims it, how fast you swipe sets the leg (swipe
// too hard and you hook it), a curved swipe draws or fades it. Doink it off the upright and it might still go in.
// Real sizes: uprights 18 feet 6 inches apart, a 10-foot crossbar; the kick is the line of scrimmage plus 17 yards.
import {THREE,stage,lvD,player,setPose,kicking,crowd,seatMat,turfMat,blades,nightSky,glare,canvasTex,noise,SND,clamp,lerp,ease,rand} from './core.js';
import {choose,goalBar,weather,snowCover} from './modes.js';
const YD=.9144,G=9.81,KD=.005,HALF=2.82,BAR=3.05,UP=10.7;let VMAX=28.5;
const DIST0=[25,32,38,43,47,51,55,60],VAL=[8,10,11,12,13,14,15,17];
const MAKES=v=>`${v} make${v===1?'':'s'}`;
// the career: dist (yards), wind (miles an hour, from..to), sky (rain and snow: a slick ball gives up a little leg and the needle runs
// faster), clock (seconds on the play clock), h (0 middle, 1 left hash, 2 right hash; otherwise they take turns)
const EV=[
 {n:'Rookie camp',d:'Four short kicks and no wind. Show the coach a clean swing.',lv:0,dist:[22,25,28,32],wind:[0,0],g:[2,3,4]},
 {n:'First preseason game',d:'Five kicks out to 40 yards with a light breeze.',lv:.1,dist:[25,29,33,36,40],wind:[0,5],g:[3,4,5]},
 {n:'Off the hash',d:'Every ball is spotted on a hash mark, so the angle is always against you.',lv:.15,dist:[24,28,33,38,42],wind:[0,6],hash:1,g:[3,4,5]},
 {n:'Rainy Sunday',d:'A wet ball: it comes off your foot slower and the needle moves faster.',lv:.2,dist:[27,31,35,39,43],wind:[3,8],sky:'rain',g:[2,4,5]},
 {n:'Prime time',d:'Six kicks, the last one from 52. The whole league is watching.',lv:.3,dist:[30,35,40,44,48,52],wind:[2,9],g:[3,5,6]},
 {n:'Lakefront wind',d:'Fifteen miles an hour and up. Trust the ribbons, not your eyes.',lv:.3,dist:[28,33,37,41,45],wind:[15,20],g:[2,4,5]},
 {n:'Hurry-up offense',d:'No timeouts. Seven seconds on the play clock for every kick.',lv:.35,dist:[29,34,39,43,47],wind:[2,8],clock:7,g:[3,4,5]},
 {n:'Snow game',d:'Snow on the field and in the air. They shoveled you a spot.',lv:.35,dist:[25,30,34,38,42],wind:[5,12],sky:'snow',g:[2,4,5]},
 {n:'Long-range tryout',d:'Nothing under 48 yards. You will want some leg strength for this one.',lv:.4,dist:[48,50,53,56,58],wind:[0,6],g:[2,4,5]},
 {n:'Wild card',d:'Win or go home: rain, wind and six kicks.',lv:.5,dist:[33,37,42,46,50,53],wind:[8,14],sky:'rain',g:[3,5,6]},
 {n:'Conference title',d:'On the road in the cold, with the play clock running.',lv:.6,dist:[36,41,45,49,52,55],wind:[8,16],clock:9,g:[3,5,6]},
 {n:'The championship',d:'Seven kicks. The last one is 60 yards for the ring.',lv:.7,dist:[35,40,45,48,52,55,60],wind:[5,14],g:[4,6,7]}];
const SIT=['Down 2, three seconds left','Tied, no time on the clock','Down 1, the season on the line','Tied in overtime','Down 3, one play left','Down 2 in the playoffs','Tied in the title game'];
function field(){return canvasTex(1536,2048,(c,w,h)=>{const s=w/48.8,X=m=>(m+24.4)*s,Z=m=>m*s;      // x -24.4..24.4 m, z 0 (the end line) .. 65 m
 for(let i=0;i<14;i++){c.fillStyle=i%2?'#40692d':'#4a7634';c.fillRect(0,Z(9.144+(i-1)*4.572),w,4.572*s)}
 c.fillStyle='#1e3a8a';c.fillRect(0,0,w,Z(9.144));noise(c,w,h,.07,70000,'10,40,10');
 c.save();c.translate(X(0),Z(4.6));c.font=`italic 900 ${s*5.2}px "Barlow Condensed",Impact,sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillStyle='rgba(248,250,252,.9)';c.fillText('B F S',0,0);c.restore();
 c.strokeStyle='rgba(255,255,255,.9)';c.lineWidth=s*.11;c.strokeRect(X(-24.4)+2,2,w-4,h);
 for(let y=0;y<=60;y++){const z=Z(9.144+y*YD);if(y%5===0){c.lineWidth=y===0?s*.2:s*.11;c.beginPath();c.moveTo(X(-24.4),z);c.lineTo(X(24.4),z);c.stroke()}
  else{c.lineWidth=s*.1;for(const x of [-24.1,-HALF,HALF,23.5]){c.beginPath();c.moveTo(X(x),z);c.lineTo(X(x+.6),z);c.stroke()}}}
 c.fillStyle='rgba(255,255,255,.9)';c.font=`700 ${s*1.75}px "Barlow Condensed",Impact,sans-serif`;c.textAlign='center';c.textBaseline='middle';
 for(let y=10;y<=50;y+=10)for(const sx of [-1,1]){c.save();c.translate(X(sx*16.5),Z(9.144+y*YD));c.rotate(sx*Math.PI/2);c.fillText(String(y).split('').join(' '),0,0);c.restore()}},{})}
export async function start(el,done,hud,cfg){VMAX=28.5;
 const S=await stage(el,{lens:{fall:.4,grade:[1,1,1.02]},bg:'#060b1a',bloom:.32,exposure:.98,fov:34,hfov:24,envI:.55,env:'night',ground:'#2c4a22'});const {scene,camera}=S;scene.fog=new THREE.Fog('#060b1a',70,190);
 nightSky(scene,{haze:'#1d2a47'});
 const f=new THREE.Mesh(new THREE.PlaneGeometry(48.8,65),turfMat(field()));f.rotation.x=-Math.PI/2;f.position.set(0,0,32.5);f.receiveShadow=true;scene.add(f);const gb=blades(scene,{color:'#4a7632',light:1.25,r:5});
 const out=new THREE.Mesh(new THREE.PlaneGeometry(400,400),new THREE.MeshStandardMaterial({color:'#2c4a22',roughness:1}));out.rotation.x=-Math.PI/2;out.position.set(0,-.02,40);scene.add(out);
 scene.add(new THREE.HemisphereLight('#a7c0ff','#14250f',.4));
 const key=new THREE.DirectionalLight('#fff6e4',2.5);key.position.set(15,30,45);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-20,right:20,top:25,bottom:-50,near:1,far:120});key.shadow.bias=-.0004;scene.add(key);
 // the stands on three sides, the roof and its lights, a ribbon board
 const tier=seatMat(80,'#1c3474'),tier2=seatMat(90,'#1c3474');const rows=[];
 for(let r=0;r<13;r++){const y=1.8+r*.95;const a=new THREE.Mesh(new THREE.BoxGeometry(80,.95,1.3),tier);a.position.set(0,y-.47,-10-r*1.3);scene.add(a);rows.push({n:145,at:t=>new THREE.Vector3(lerp(-38,38,t),y,-10-r*1.3)});
  for(const sx of [-1,1]){const b=new THREE.Mesh(new THREE.BoxGeometry(90,.95,1.3),tier2);b.rotation.y=-sx*Math.PI/2;b.position.set(sx*(30+r*1.3),y-.47,35);scene.add(b);rows.push({n:130,face:-sx*Math.PI/2,at:t=>new THREE.Vector3(sx*(30+r*1.3),y,lerp(-8,80,t))})}}
 const fans=crowd(scene,rows,{dim:.2,pal:['#1e3a8a','#f8fafc','#1e3a8a','#facc15','#dc2626','#111827','#1e3a8a']});
 const lampM=new THREE.MeshBasicMaterial({color:'#fffdf0'});for(let i=-9;i<=9;i++){const l=new THREE.Mesh(new THREE.BoxGeometry(2.6,.3,.5),lampM);l.position.set(i*4.4,19.6,-30.5);scene.add(l)}
 for(const sx of [-1,1])for(let i=0;i<10;i++){const l=new THREE.Mesh(new THREE.BoxGeometry(.5,.3,2.6),lampM);l.position.set(sx*51,19.6,-4+i*9);scene.add(l)}
 const roofM=new THREE.MeshStandardMaterial({color:'#0a0f1d',roughness:.8,metalness:.3});const rf=new THREE.Mesh(new THREE.BoxGeometry(120,.6,24),roofM);rf.position.set(0,20.2,-24);scene.add(rf);for(const sx of [-1,1]){const r2=new THREE.Mesh(new THREE.BoxGeometry(24,.6,110),roofM);r2.position.set(sx*46,20.2,35);scene.add(r2)}
 const ribT=canvasTex(2048,64,(c,w,h)=>{c.fillStyle='#030712';c.fillRect(0,0,w,h);const g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,'#facc15');g.addColorStop(.5,'#ff4fd8');g.addColorStop(1,'#facc15');c.fillStyle='#e8edf5';c.font='italic 900 46px "Barlow Condensed",Impact,sans-serif';c.textBaseline='middle';c.fillText('BFS  ·  FIELD GOAL CHALLENGE  ·  BFS  ·  FIELD GOAL CHALLENGE  ·',0,h/2+2)});ribT.wrapS=THREE.RepeatWrapping;ribT.repeat.set(2,1);
 const rib=new THREE.Mesh(new THREE.BoxGeometry(76,1,.2),new THREE.MeshBasicMaterial({map:ribT}));rib.position.set(0,1.2,-9.6);scene.add(rib);
 // the goalposts: a gooseneck, the crossbar, two uprights and a ribbon on top of each that streams in the wind
 const gpM=new THREE.MeshStandardMaterial({color:'#facc15',roughness:.35,metalness:.2,emissive:'#3f2d00',emissiveIntensity:.25});const cyl=(r,l)=>new THREE.CylinderGeometry(r,r,l,14);
 const base=new THREE.Mesh(cyl(.09,BAR-.6),gpM);base.position.set(0,(BAR-.6)/2,-1.8);const neck=new THREE.Mesh(new THREE.TorusGeometry(.9,.08,10,20,Math.PI/2),gpM);neck.rotation.y=-Math.PI/2;neck.position.set(0,BAR-.6,-.9);
 const cross=new THREE.Mesh(cyl(.07,HALF*2),gpM);cross.rotation.z=Math.PI/2;cross.position.set(0,BAR,0);
 const upL=new THREE.Mesh(cyl(.055,UP),gpM);upL.position.set(-HALF,BAR+UP/2,0);const upR=upL.clone();upR.position.x=HALF;[base,neck,cross,upL,upR].forEach(m=>{m.castShadow=true;scene.add(m)});
 const pad=new THREE.Mesh(new THREE.CylinderGeometry(.22,.22,1.8,14),new THREE.MeshStandardMaterial({color:'#1e3a8a',roughness:.6}));pad.position.set(0,.9,-1.8);scene.add(pad);
 const flags=[];for(const sx of [-1,1]){const g=new THREE.PlaneGeometry(1.1,.14,10,1);g.translate(.55,0,0);const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:'#f97316',side:THREE.DoubleSide,roughness:.6,emissive:'#7c2d12',emissiveIntensity:.3}));m.position.set(sx*HALF,BAR+UP-.1,0);scene.add(m);flags.push({m,p0:Float32Array.from(g.attributes.position.array)})}
 const WN=260,wp=new Float32Array(WN*3);for(let i=0;i<WN;i++)wp.set([rand(-26,26),rand(.5,16),rand(-6,62)],i*3);
 const wind3=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(wp,3)),new THREE.PointsMaterial({color:'#e2e8f0',size:.09,transparent:true,opacity:.35,depthWrite:false}));scene.add(wind3);
 const ballT=canvasTex(1024,512,(c,w,h)=>{c.fillStyle='#6e3517';c.fillRect(0,0,w,h);noise(c,w,h,.22,30000,'40,15,5');noise(c,w,h,.10,14000,'200,130,90');c.strokeStyle='rgba(25,10,4,.85)';c.lineWidth=5;for(const x of [0,w/4,w/2,3*w/4,w]){c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke()}
  c.fillStyle='#ece9e2';for(const y of [.17,.80])c.fillRect(0,h*y,w,h*.035);c.fillRect(w/2-3,h*.36,6,h*.28);for(let k=0;k<8;k++)c.fillRect(w/2-20,h*(.37+k*.036),40,7)});
 const ballB=canvasTex(1024,512,(c,w,h)=>{c.fillStyle='#777';c.fillRect(0,0,w,h);c.fillStyle='#fff';for(let k=0;k<26000;k++){c.beginPath();c.arc(Math.random()*w,Math.random()*h,1.7,0,7);c.fill()}});
 const bp_=[];for(let k=0;k<=28;k++){const u=k/28*2-1;bp_.push(new THREE.Vector2(Math.max(0,.0865*Math.pow(1-Math.pow(Math.abs(u),2.15),.86)),u*.142))}
 const bg=new THREE.LatheGeometry(bp_,32);bg.rotateX(Math.PI/2);const ball=new THREE.Mesh(bg,new THREE.MeshStandardMaterial({map:ballT,bumpMap:ballB,bumpScale:1,roughness:.55}));ball.castShadow=true;scene.add(ball);
 const TR=70,trP=new Float32Array(TR*3),trail=new THREE.Line(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(trP,3)),new THREE.LineBasicMaterial({color:'#fde68a',transparent:true,opacity:.75,blending:THREE.AdditiveBlending}));trail.frustumCulled=false;scene.add(trail);let trN=0;
 // the players: the kicker, the holder and the line in front of them
 const kicker=await player('football','#1e3a8a','#facc15',3,'BFS'),holder=await player('football','#1e3a8a','#facc15',8,'');
 scene.add(kicker.obj,holder.obj);holder.play('idle');const kk=kicking(kicker);
 const _kh=new THREE.Vector3(0,1.95,0),_kp=a=>[a.obj.position,a.obj.position.clone().add(_kh)];S.keep=()=>kick&&kick.launched?[]:[].concat(_kp(kicker),_kp(holder)).filter(Boolean);   // keep the players on screen
 const line=[];for(let k=0;k<10;k++){const def=k>=5;const a=await player('football',def?'#b91c1c':'#1e3a8a',def?'#f8fafc':'#facc15',def?[90,94,97,55,99][k-5]:[62,55,71,64,78][k],'','football_far',{tall:1.06,weight:def?.5:.8,muscle:.9,neck:1.1,limb:.75});scene.add(a.obj);a.play('idle');line.push({a,def,dx:(k%5-2)*.95+(def?.42:0),k:k%5})}
 const GM=await choose(S,{id:'fg',sport:'Football',title:'Field Goal',how:['Eight kicks, from 25 to 60 yards, off the hashes and the middle.','Step 1: drag left or right to set the ring on the posts. Read the ribbons on the uprights and aim into the wind (the dotted line shows the flight at the lower levels). Let go to lock it.','Step 2: hold anywhere to swing. Let go in the green: it starts at just enough leg, and the top of it is a PERFECT kick. Into the red you overswing and hook it.','Step 3: the accuracy needle sweeps. Tap as it crosses the middle line: early hooks it left, late pushes it right. It moves faster on longer kicks and higher levels.','From Pro up the play clock runs. Let it reach zero and it is delay of game: five yards back.'],keys:[['← →','aim'],['Space','hold and let go for power, tap for accuracy']],touch:'The KICK button does steps 2 and 3, so your left thumb can keep aiming.',unit:MAKES,events:EV,
  up:[{k:'leg',n:'Leg strength',d:'More distance: about two extra yards a level.'},{k:'acc',n:'Accuracy',d:'A wider middle on the accuracy needle.'},{k:'nerve',n:'Nerves',d:'The needle moves slower.'}],
  modes:[{k:'winner',n:'Game winner',d:'Every kick is for the win, and each one is harder than the last. One miss and it is over.',unit:v=>`${v} game${v===1?'':'s'} won`},
   {k:'long',n:'Longest kick',d:'Start at 35 yards. Every make moves you back three. Two misses and you are done.',unit:v=>v?`${v} yards`:'no makes'}],
  daily:r=>{const sky=['','','rain','snow'][Math.floor(r()*4)],w=Math.floor(r()*16);return {n:sky==='snow'?'Snow bowl':sky==='rain'?'Mud bowl':w>10?'Gale force':'Six for the day',d:`Six kicks${sky?` in the ${sky}`:''}, wind up to ${w+3} miles an hour.`,lv:.35,dist:Array.from({length:6},(_,i)=>Math.round(26+i*5+r()*5)),wind:[w,w+3],sky,g:[3,5,6]}}},cfg,c=>{S.stop();start(el,done,hud,c)},done);
 const LV=GM.lv,MO=GM.k,EVT=GM.ev,D=GM.D,CL=MO==='classic',SKY=EVT?EVT.sky||'':MO==='winner'?['','rain','','snow'][Math.floor(GM.rnd()*4)]:'',N=EVT?EVT.dist.length:CL?8:1e9;
 VMAX=(28.5+GM.up('leg')*.55)*(SKY?.975:1);const wx=weather(S,SKY),goal=goalBar(S,GM,{unit:MAKES});let misses=0;
 if(SKY==='snow'){gb.visible=false;out.material.color.set('#c3ccd6');scene.fog=new THREE.Fog('#141c2e',38,150);snowCover(scene,48.8,65,0,EVT?EVT.dist.map((d,k)=>{const x=[0,-HALF,HALF][EVT.hash?1+k%2:k===0?0:k%3];return [x-1.6,d*YD-1.4,x+1.6,d*YD+2.2]}):[])}
 if(SKY==='rain'){f.material.roughness=.42;scene.fog=new THREE.Fog('#0a1120',45,160)}
 let i=0,pts=0,makes=0,long=0,phase='intro',kick=null,res=null,resT=0,wind=null,spot=null;
 const DIST=EVT?[...EVT.dist]:CL?[...DIST0]:MO==='long'?[35]:[33];
 const right=()=>CL?`${pts} PTS`:MO==='long'?(long?`LONG ${long}`:'')+` · ${2-misses} MISS${misses===1?'':'ES'} LEFT`:MO==='winner'?`${makes} WON`:`${makes}/${N}`;
 const tick=()=>{hud(`${N<1e9?`Kick ${Math.min(i+1,N)}/${N} · `:''}${CL?pts+' pts':makes+' made'}`);S.board({style:'nfl',t:[{n:'BFS',v:CL?pts:makes,c:'#1e3a8a'}],c:[N<1e9?`Kick ${Math.min(i+1,N)}/${N}`:MO==='long'?(long?`Long ${long}`:'')||null:null,[`${DIST[Math.min(i,DIST.length-1)]} yards`,'hi'],['Middle','Left hash','Right hash'][spot?spot.h:0],MO==='long'?`${2-misses} miss${misses===1?'':'es'} left`:null]});goal(makes);if(CL)GM.say(Math.min(GM.on?200:100,pts))};
 const windTxt=w=>{if(w.mph<1)return 'No wind';const ang=Math.atan2(w.x,-w.z)*180/Math.PI;const dir=Math.abs(ang)<30?'in your face':Math.abs(ang)>150?'at your back':ang>0?'left to right':'right to left';return `Wind ${w.mph} mph ${dir}`};
 // the holder: down on his right knee, left foot planted, one finger on top of the ball
 const HOLD={Spine:[.05,.62,.80],RightUpLeg:[-.12,-1,.06],RightLeg:[0,-.16,-1],LeftUpLeg:[.16,-.10,1],LeftLeg:[.02,-1,-.10],hR:[.06,.36,.50],hL:[.17,.40,.42],eR:[-1,-.1,-.3],eL:[1,.1,-.2],gR:.45,gL:.4,Head:[0,1,.5]};
 const setup=()=>{GM.round(i);const d=DIST[i];const h=EVT&&EVT.hash?1+i%2:i===0?0:i%3;spot={x:[0,-HALF,HALF][h],z:d*YD,h};
  const u7=Math.min(1,i/7),mph=EVT?Math.round(GM.rand(...EVT.wind)):Math.round((i===0?GM.rand(0,4):GM.rand(lerp(3,9,u7),lerp(8,20,u7)))*(1+D*.7));const a=GM.rand(0,Math.PI*2),mps=mph*.44704;wind={mph,x:Math.sin(a)*mps,z:-Math.cos(a)*mps};
  holder.obj.position.set(spot.x+.56,0,spot.z-.06);holder.obj.rotation.y=-Math.PI/2;setPose(holder,HOLD,1,true);
  kk.ready(new THREE.Vector3(spot.x,0,spot.z),Math.PI-Math.atan2(-spot.x,spot.z));gb.position.set(spot.x,0,spot.z);
  line.forEach(L=>{L.a.obj.position.set(spot.x+L.dx,0,spot.z-(L.def?7.7:6.6));L.a.obj.rotation.y=L.def?0:Math.PI;L.a.rate=60;setPose(L.a,'threePoint',1,true);L.a.play('idle');L.jump=null});
  ball.position.set(spot.x,.145,spot.z);ball.rotation.set(-1.42,0,0);trN=0;trail.visible=false;
  // the kick camera: low, just behind the kicker, looking over his shoulder at the posts
  {const ph=camera.aspect<.9;S._dolly=0;camera.position.set(spot.x*.93+(ph?.55:1.15),ph?2.15:1.95,spot.z+(ph?6.4:5.7));camera.lookAt(spot.x*.35+(ph?0:.1),lerp(ph?3.4:2.9,ph?4.6:4.2,Math.min(1,i/7)),0)}tick();if(phase==='aim')playClock();S.tip(i===0&&(CL||GM.i===0)?'Drag left or right to aim into the wind · let go to lock it':windTxt(wind))};
 // from Pro up the play clock runs. Let it hit zero and it's delay of game: five yards back, like the real rule (once a kick)
 let flag=-1;const delay=()=>{if(phase==='acc'||mode==='charge'||kick||flag===i)return;flag=i;DIST[i]+=5;S.call('DELAY OF GAME','bad',`Five yards back: now ${DIST[i]}`);SND.whistle();phase='aim';aimX=0;mode=null;sw0=null;ring.visible=false;dots.visible=false;setup()};
 const playClock=()=>{if((D>0||EVT&&EVT.clock)&&flag!==i&&DIST[i]<60&&(CL||D>.2||EVT&&EVT.clock))S.clock(EVT&&EVT.clock||lerp(16,8,Math.min(1,D)),delay,'PLAY CLOCK')};
 setup();S.call(`${DIST[0]} YARDS`,'gold',CL?'Eight kicks. Make them all.':MO==='winner'?SIT[0]:MO==='long'?'Every make moves you back three':EVT.n);setTimeout(()=>{phase='aim';playClock()},900);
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
 kick={p:new THREE.Vector3(spot.x,.15,spot.z),v:new THREE.Vector3(Math.sin(yaw)*Math.cos(la)*v,Math.sin(la)*v,-Math.cos(yaw)*Math.cos(la)*v),curl,t:-kk.lead,launched:false,crossed:false,pw};phase='run';kk.go();S.tip('')};
const swingStart=()=>{if(phase!=='aim'&&phase!=='set')return;S.clock(0);need=needPw();phase='set';mode='charge';ring.visible=true;const top=1;chg.zones([[clamp(need,0,.99),top,'green'],[top-.04,top,'green'],[1,1.15,'red']]);chg.start()};
S.act={down:()=>{if(phase==='acc')accDone();else{sw0=null;swingStart()}},up:()=>{if(mode==='charge'&&!sw0)swingEnd()}};S.pads([{a:'act',label:'KICK'}]);S.stick(true,1);
S.onDown=p=>{if(phase==='acc'){accDone();return}if(mode==='charge')return;if(phase!=='aim'&&phase!=='set')return;sw0=p;aim0=aimX;ring.visible=true;need=needPw();
 if(phase==='aim'){phase='aimdrag';mode='aim';drawPath()}else swingStart()};
S.onMove=p=>{if(!sw0)return;if(mode==='charge'&&Math.abs(p.x-sw0.x)+Math.abs(p.y-sw0.y)>16){chg.hide();mode='aim';phase='aimdrag';sw0=p;aim0=aimX;return}
 if(mode==='aim'){aimX=clamp(aim0+(p.x-sw0.x)/p.w*7,-6,6);drawPath()}};
S.onUp=()=>{if(!sw0)return;sw0=null;
 if(mode==='aim'){mode=null;phase='set';drawPath();S.tip('Hold anywhere to kick · let go in the green');return}
 if(mode==='charge')swingEnd()};
const swingEnd=()=>{mode=null;const v=chg.stop();ring.visible=false;dots.visible=false;const pw=v;
 if(pw<need)S.grade(need-pw>.08?'WAY SHORT':'JUST SHORT','bad','Hold a little longer');else if(pw>1)S.grade(pw>1.06?'HOOKED IT':'OVERSWUNG','bad','Let go before the red');
 else if(pw>=.96)S.grade('PERFECT LEG','perfect','Every yard you had');else S.grade('GOOD LEG','good','Enough to get there');
 // step 3, accuracy (like Madden): the needle sweeps, tap as it crosses the middle. Off-centre hooks it (left) or pushes it (right)
 phase='acc';accPw=pw;acc.speed=(1.05+D*.75)*(1+Math.min(i,12)*.04)*(1-GM.up('nerve')*.055)*(SKY?1.14:1);acc.green=clamp(.15-D*.06-i*.005,.06,.15)+(D<.15?.04:0)+GM.up('acc')*.011;acc.start();S.tip('Tap as the needle crosses the middle')};
let accPw=0;const acc=S.sweep({label:'ACCURACY'});S.state=()=>({phase,i,pts,makes});   // (read by the test scripts)
const accDone=()=>{const e=acc.stop();const g=acc.green;let curl,tx=aimX;
 if(Math.abs(e)<=g*.35){curl=0;S.grade('DEAD CENTER','perfect','Straight as a string')}
 else if(Math.abs(e)<=g){curl=e*.6;S.grade(e<0?'A HAIR LEFT':'A HAIR RIGHT','good','Still on line')}
 else{curl=e*(1.6+D*.6);S.grade(e<0?'HOOKED IT':'PUSHED IT','bad',e<0?'Tapped early: it hooks left':'Tapped late: it drifts right')}
 launch(tx,accPw,curl)};
 const fail=(big,sub)=>{res='miss';misses++;resT=S.t;S.call(big,'bad',sub);SND.groan();tick()};
 const good=(big,sub)=>{res='good';resT=S.t;makes++;long=Math.max(long,DIST[i]);const v=CL?VAL[i]:0;pts+=v;SND.cheer(1.2);SND.whistle();fans.cheer(1);S.call(big,'good',v?`${sub} · +${v}`:sub);S.confetti(new THREE.Vector3(kick.p.x,kick.p.y,-.5),130,['#facc15','#1e3a8a','#ffffff']);tick()};
 // the ball crosses the plane of the posts
 const judge=()=>{const x=kick.p.x,y=kick.p.y,ax=Math.abs(x);
  if(ax<HALF&&Math.abs(y-BAR)<.13){SND.post();if(y>=BAR)good('DOINK... GOOD!','Off the crossbar and over');else{kick.v.z*=-.3;kick.v.y*=.5;fail('DOINK!','Off the crossbar, no good')}return}   // over the bar's middle: it rolls over
  if(y<BAR){fail('NO GOOD',kick.pw<.95?'Short of the bar. Hold a little longer':'Under the bar');return}
  if(Math.abs(ax-HALF)<.16&&y<BAR+UP){SND.post();if(ax<HALF){kick.v.x*=-.35;good('DOINK... GOOD!','Off the upright and in')}else{kick.v.x*=-.4;kick.v.z*=.3;fail('DOINK!','Off the upright')}return}
  if(ax<HALF)good(ax<.5?'RIGHT DOWN THE MIDDLE':'IT IS GOOD!',`${DIST[i]} yards`);
  else fail(x<0?'WIDE LEFT':'WIDE RIGHT',Math.abs(lastCurl)>.5&&Math.sign(lastCurl)===Math.sign(x)?(lastCurl<0?'Hooked it: tap right as the needle hits the middle':'Pushed it: tap a touch sooner'):Math.abs(wind.x)>2.5?'Aim into the wind':'Line the dotted path up on the posts')};
 S.focus=()=>Math.abs(camera.position.z)+3.5;
 S.onFrame=(dt,t)=>{wx.tick(dt,wind||undefined);kicker.update(dt);holder.update(dt);line.forEach(L=>L.a.update(dt));fans.update(t,dt);ribT.offset.x=(t*.03)%1;
  if(phase==='acc'&&acc.on&&S.t-acc.t0>1.8)accDone();
  if(window.__bfs3dAuto&&phase==='aim'&&!kick)launch(-wind.x*.09*spot.z/20,Math.min(1,needPw()+.05));   // test hook
  {const ax=S.axis().x;if(ax&&mode!=='charge'&&(phase==='aim'||phase==='set')){if(phase==='aim'){phase='set';need=needPw();S.tip((S.touch?'Hold KICK':'Hold space')+' · let go in the green')}ring.visible=true;aimX=clamp(aimX+ax*dt*2.6,-6,6);drawPath()}}
  ring.position.set(lerp(ring.position.x,aimX,Math.min(1,dt*14)),BAR+1.6,.05);
  const ws=Math.min(1,wind.mph/18),wy=Math.atan2(-wind.z,wind.x);flags.forEach(F=>{F.m.rotation.y=wy;const P=F.m.geometry.attributes.position;for(let k=0;k<P.count;k++){const x=F.p0[k*3];P.setY(k,F.p0[k*3+1]-x*(1-ws)*.8);P.setZ(k,Math.sin(t*(6+ws*10)-x*6)*.08*x*(.3+ws))}P.needsUpdate=true});
  const WP=wind3.geometry.attributes.position;for(let k=0;k<WN;k++){let x=WP.getX(k)+wind.x*dt*1.2,z=WP.getZ(k)+wind.z*dt*1.2;if(x>26)x-=52;if(x<-26)x+=52;if(z>62)z-=68;if(z<-6)z+=68;WP.setX(k,x);WP.setZ(k,z)}WP.needsUpdate=true;wind3.material.opacity=.08+ws*.4;
  if(kick){kick.t+=dt;
   kk.at(kick.t);
   // the line fires on the snap: blockers stand up and square off, rushers drive in and leap with their hands up
   if(!kick.snap&&kick.t>-.62){kick.snap=1;line.forEach(L=>{L.a.rate=9;setPose(L.a,L.def?'rush':'block',1)})}
   if(kick.snap)line.forEach(L=>{if(L.def&&L.jump==null)L.a.obj.position.z=Math.min(spot.z-7.15,L.a.obj.position.z+dt*.9)});
   if(!kick.launched){
    if(kick.t>=0){kick.launched=true;SND.kick();line.forEach(L=>{if(L.def){L.a.rate=16;L.a.ground=false;setPose(L.a,'leap',1);L.jump=-.02*L.k}})}}
   else{
    if(kick.t>.35&&!kick.up){kick.up=1;holder.rate=6;setPose(holder,{...HOLD,Spine:[0,1,.16],Head:[0,1,.1],hR:[-.3,.55,.35],hL:[.2,.62,.4]},1)}
    for(let s=0;s<6;s++){const h=dt/6,v=kick.v,sp=v.length();
     // drag, gravity, the wind pushing it, and the hook or fade from the swipe
     v.x+=(-KD*sp*v.x+wind.x*.12+kick.curl*1.4*Math.min(1,kick.t))*h;v.z+=(-KD*sp*v.z+wind.z*.08)*h;v.y+=(-G-KD*sp*v.y)*h;kick.p.addScaledVector(v,h);
     if(!kick.crossed&&kick.p.z<=0){kick.crossed=true;if(!res)judge()}
     if(kick.p.y<.09){kick.p.y=.09;v.y*=-.4;v.x*=.5;v.z*=.5}}
    ball.position.copy(kick.p);ball.rotation.x-=dt*14;
    if(trN<TR){trP.set([kick.p.x,kick.p.y,kick.p.z],trN*3);trN++;trail.geometry.setDrawRange(0,trN);trail.geometry.attributes.position.needsUpdate=true;trail.visible=true}
    line.forEach(L=>{if(L.def&&L.jump!=null){L.jump+=dt;L.a.obj.position.y=Math.max(0,Math.sin(clamp(L.jump*5.2,0,Math.PI))*.62);if(L.jump*5.2>Math.PI&&!L.a.ground){L.a.ground=true;L.a.rate=8;setPose(L.a,'block',1)}}});
    const cz=Math.max(kick.p.z+9,9),cp=new THREE.Vector3(kick.p.x*.6,Math.max(2.2,kick.p.y*.55+1.5),cz);camera.position.lerp(cp,dt*1.6);camera.lookAt(lerp(kick.p.x,0,.5),Math.max(3.5,kick.p.y*.7),Math.min(kick.p.z-6,0));
    if(!res&&!kick.crossed&&(kick.t>6||kick.p.y<=.1&&kick.t>.5))fail('NO GOOD',kick.pw<.95?'Short. Hold a little longer for more leg':'It died in the wind')}
   if(res&&!kick.mood&&kk.done&&S.t-resT>.3){kick.mood=1;kicker.rate=7;setPose(kicker,res==='good'?'celebrate':'despair',1)}
   if(res&&S.t-resT>2.2){const m=res==='miss';kick=null;res=null;if(!S.again(m)){i++;if(MO==='long')DIST[i]=DIST[i-1]+(m?0:3);if(MO==='winner')DIST[i]=Math.min(58,Math.round(33+i*2.6+GM.rand(-2,3)))}if(MO==='winner'&&m||MO==='long'&&misses>1||i>=N){finish();return}phase='aim';aimX=0;setup();if(MO==='winner')S.call(`${DIST[i]} YARDS`,'gold',SIT[i%SIT.length])}}};
 const finish=()=>{phase='done';setTimeout(()=>{const t=`${makes} of ${N<1e9?N:i} field goals${N<1e9&&makes===N?', a perfect day':''}${makes?`, long of ${long} yards`:''}.`;GM.finish(CL?Math.min(GM.on?200:100,pts):MO==='long'?long:makes,t)},800)};
 return {stop:()=>S.stop()}}
