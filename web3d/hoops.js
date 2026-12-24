// BFS Basketball: the building every basketball game is played in: the floor, the basket and its net, the crowd, the ball and how it comes
// off iron and glass. The games themselves are in halfcourt.js (three on three) and oneone.js (one on one).
// Real dimensions: a 10-foot rim 18 inches across, the free-throw line 15 feet from the backboard, the corner three at 22 feet.
import {THREE,stage,crowd,seatMat,floorMat,canvasTex,noise,SND,lerp,myMan} from './core.js';
import {UPS} from './me.js';
import {choose} from './modes.js';
import {trioOf} from './squad.js';
const G=9.81,RIM_H=3.048,RIM_R=.2286,BALL_R=.12,BOARD_Z=-.38;
function court(){return canvasTex(2048,2048,(c,w,h)=>{const s=w/18,X=m=>(m+9)*s,Z=m=>(m+1.6)*s;      // x -9..9, z -1.6..16.4 (the rim at 0,0)
 // maple planks
 for(let i=0;i<w;i+=22){const g=172+Math.random()*20;c.fillStyle=`rgb(${g+22},${g-18},${g-72})`;c.fillRect(i,0,22,h);for(let y=Math.random()*-400;y<h;y+=300+Math.random()*300){c.fillStyle='rgba(60,30,10,.25)';c.fillRect(i,y,22,2)}}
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
const TRIOHOW=['You are always the man with the ball, or the man guarding it. PASS goes to the teammate you point at, or to the most open one (he has the yellow tag). Hold PASS and one comes to set a screen: run your man into it.','The skill stick (I J K L, the right stick, or a flick on the right of the screen) does the moves: to the side a crossover, toward the rim a spin, back a step back, slanting back a side step, and close in a euro step. A different move straight after another is a combo; it takes legs.','Bodies count. Hold BODY to turn your back and lean on a smaller man, then flick for a drop step or a turnaround. On defense hold it and stand still: if he runs into your chest it is a charge.','Beat your man and somebody has to leave his own to stop you. That is when a teammate is open.','A ball you win goes back past the arc before you can score: dribble it out or pass it out.','Shots miss toward somebody. JUMP under the rebound as it comes down. On defense SWITCH takes another man.','Everything a man can do comes from his ratings, so the draft, the market and trades change how your club plays.'];
const ONEHOW=['With the ball: the stick dribbles. MOVE and the side away from the ball is a crossover (between the legs or behind the back at speed); the side the ball is on is a hesitation; toward the rim is a spin; away from it is a step back; nothing held is a pump fake.','The green on the shot meter is wide when you are open and shrinks when he gets a hand up. Beat him first, then shoot. Drive hard past him for a layup or a dunk.','On defense stay between him and the rim. JUMP as he shoots. STEAL when he dips to cross over and the ball drops low; a shoulder shake with the ball still high is a fake.'];
export async function start(el,done,hud,cfg){
 const S=await stage(el,{game:'hoops',lens:{fall:.45,grade:[1.03,1,.96],con:1.08},bg:'#0b1020',bloom:.35,exposure:.82,fov:42,hfov:34,envI:.55,env:'arena',ground:'#8a6238'});const {scene,camera}=S;const mir=S.mirror();scene.fog=new THREE.Fog('#0b1020',18,46);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(18,18),floorMat(court(),'wood',mir));floor.rotation.x=-Math.PI/2;floor.position.set(0,0,7.4);floor.receiveShadow=true;scene.add(floor);mir.hide.push(floor);
 const apron=new THREE.Mesh(new THREE.PlaneGeometry(80,80),new THREE.MeshStandardMaterial({color:'#0b0f1a',roughness:.9}));apron.rotation.x=-Math.PI/2;apron.position.y=-.01;scene.add(apron);mir.hide.push(apron);
 scene.add(new THREE.HemisphereLight('#b9c7ff','#2a1a0c',.35));
 const key=new THREE.SpotLight('#fff4e0',90,40,.55,.6,1.4);key.position.set(3,14,9);key.target.position.set(0,0,3);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0003;scene.add(key,key.target);
 for(const [x,z] of [[-7,2],[7,2],[-7,11],[7,11]]){const l=new THREE.SpotLight('#eef3ff',35,40,.6,.8,1.6);l.position.set(x,13,z);l.target.position.set(x*.3,0,z*.7);scene.add(l,l.target)}
 // the stands and the crowd around the court, a scoreboard ribbon, lights in the rafters
 const tier=seatMat(26,'#1b2f63'),tier2=seatMat(22,'#1b2f63');const rows=[];
 for(let r=0;r<15;r++){   // a full lower and upper bowl, so every camera angle sees a crowd, not a black void
const y=.6+r*.75,z=-3.4-r*.95;const b=new THREE.Mesh(new THREE.BoxGeometry(26,.75,.95),tier);b.position.set(0,y-.37,z);scene.add(b);rows.push({n:70,at:t=>new THREE.Vector3(lerp(-12,12,t),y,z)});
  for(const sx of [-1,1]){const b2=new THREE.Mesh(new THREE.BoxGeometry(22,.75,.95),tier2);b2.rotation.y=-sx*Math.PI/2;b2.position.set(sx*(10.5+r*.95),y-.37,7);scene.add(b2);rows.push({n:55,face:-sx*Math.PI/2,at:t=>new THREE.Vector3(sx*(10.5+r*.95),y,lerp(-3,17,t))})}}
 const fans=crowd(scene,rows,{dim:.17,pal:['#1d4ed8','#f1f5f9','#1d4ed8','#facc15','#e5e7eb','#334155','#1e3a8a','#b91c1c']});
 const ribT=canvasTex(2048,64,(c,w,h)=>{c.fillStyle='#030712';c.fillRect(0,0,w,h);const g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,'#22d3ee');g.addColorStop(.5,'#ff4fd8');g.addColorStop(1,'#22d3ee');c.fillStyle=g;c.font='italic 900 46px "Barlow Condensed",Impact,sans-serif';c.textBaseline='middle';c.fillText('BFS  ·  BASKETBALL  ·  BFS  ·  THREE ON THREE  ·  BFS  ·',0,h/2+2)});ribT.wrapS=THREE.RepeatWrapping;ribT.repeat.set(2,1);
 const rib=new THREE.Mesh(new THREE.BoxGeometry(24,.7,.1),new THREE.MeshBasicMaterial({map:ribT,toneMapped:false}));rib.position.set(0,.35,-3.0);scene.add(rib);
 const lampM=new THREE.MeshBasicMaterial({color:'#fffdf2'});for(let i=-5;i<=5;i++)for(const z of [0,7,14]){const l=new THREE.Mesh(new THREE.BoxGeometry(.9,.08,.5),lampM);l.position.set(i*2.2,12.5,z);scene.add(l)}
 // the basket: stanchion, padded base, glass backboard with its square, the rim, a net that moves
 const dark=new THREE.MeshStandardMaterial({color:'#1f2937',metalness:.6,roughness:.4});
 const pole=new THREE.Mesh(new THREE.BoxGeometry(.22,3.4,.22),dark);pole.position.set(0,1.7,BOARD_Z-1.9);pole.castShadow=true;scene.add(pole);
 const arm=new THREE.Mesh(new THREE.BoxGeometry(.16,.16,1.85),dark);arm.position.set(0,3.35,BOARD_Z-.98);scene.add(arm);
 const base=new THREE.Mesh(new THREE.BoxGeometry(1.4,1.0,1.4),new THREE.MeshStandardMaterial({color:'#1e3a8a',roughness:.7}));base.position.set(0,.5,BOARD_Z-2.2);base.castShadow=true;scene.add(base);
 const glass=new THREE.Mesh(new THREE.BoxGeometry(1.83,1.07,.03),new THREE.MeshStandardMaterial({color:'#e0f2fe',roughness:.05,metalness:.1,transparent:true,opacity:.22,depthWrite:false}));glass.position.set(0,RIM_H+.45,BOARD_Z-.015);scene.add(glass);
 const lineM=new THREE.MeshStandardMaterial({color:'#e8ecf0',roughness:.6});const bar=(w,h,x,y)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,.01),lineM);m.position.set(x,y,BOARD_Z+.002);scene.add(m)};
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
 const seams=(c,w,h,col,lw)=>{c.strokeStyle=col;c.lineWidth=lw;c.beginPath();c.moveTo(0,h/2);c.lineTo(w,h/2);c.moveTo(w/4,0);c.lineTo(w/4,h);c.moveTo(3*w/4,0);c.lineTo(3*w/4,h);c.stroke();for(const x0 of [0,w/2,w]){c.beginPath();c.ellipse(x0,h/2,w*.115,h*.36,0,0,Math.PI*2);c.stroke()}};
 const bt=canvasTex(1024,512,(c,w,h)=>{c.fillStyle='#b9521f';c.fillRect(0,0,w,h);noise(c,w,h,.16,30000,'60,20,0');noise(c,w,h,.10,16000,'255,180,120');seams(c,w,h,'#17110d',9)});
 const bh=canvasTex(1024,512,(c,w,h)=>{c.fillStyle='#777';c.fillRect(0,0,w,h);for(let y=0;y<h;y+=6)for(let x=0;x<w;x+=6){c.fillStyle='#fff';c.beginPath();c.arc(x+(y/6%2)*3+Math.random(),y+Math.random(),1.9,0,7);c.fill()}seams(c,w,h,'#000',11)});
 const ball=new THREE.Mesh(new THREE.SphereGeometry(BALL_R,48,32),new THREE.MeshStandardMaterial({map:bt,bumpMap:bh,bumpScale:1.2,roughness:.62}));ball.castShadow=true;scene.add(ball);S.ballIs=[ball,BALL_R];
 // your man
 const me=await myMan('basketball');scene.add(me.obj);me.play('idle');
 const _kh=new THREE.Vector3(0,2.08,0),_kp=a=>[a.obj.position,a.obj.position.clone().add(_kh)];S.keep=()=>[].concat(_kp(me)).filter(Boolean);   // keep the players on screen
 const T3=[['← → ↑ ↓','dribble, or slide on defense'],['Space','hold to shoot, or jump'],['Shift','a move, or reach for the steal'],['I J K L','the moves: crossover, spin, step back, side step, euro step; on defense lunge and hands up'],['Q','sprint, while your legs last'],['F','back him down; on defense, stand your ground'],['E','pass where you point, hold for a screen; on defense, switch man']];
 const GM=await choose(S,{id:'ft',sport:'Basketball',title:'BFS Basketball',club:1,d:'Three on three against the computer, to 21 or whoever leads after six minutes. Ones and twos, a twelve-second clock.',how:TRIOHOW,keys:T3,touch:'Left thumb moves, past the ring to sprint. Flick on the right for the moves. Hold SHOOT to rise, let go in the green.',up:UPS.ft,
  season:{d:'Your club, your roster: a full schedule of three on three games, then the playoffs, the draft and the market.',how:TRIOHOW,keys:T3,touch:'Left thumb moves, past the ring to sprint. Flick on the right for the moves. Hold SHOOT to rise, let go in the green.'},
  modes:[{k:'one',n:'One on one',d:'First to seven against five players, each better than the last. Dribble, shake him, shoot over him, then guard him.',unit:v=>v>=5?'Court champion':`${v} beaten`,how:ONEHOW,only:1,keys:[['← → ↑ ↓','dribble, or slide on defense'],['Space','hold to shoot, or jump'],['Shift','a move, or reach for the steal'],['I J K L','moves: spin, hesitate, step back, cross. On defense a quick slide']]}]},cfg,c=>{S.stop();start(el,done,hud,c)},done);
 let duel=null;
 // ---------------------------------------------------------------- the ball in the air: gravity, the iron, the glass, the floor
 const rimPts=[];for(let i=0;i<36;i++){const a=i/36*Math.PI*2;rimPts.push(new THREE.Vector3(Math.cos(a)*RIM_R,RIM_H,Math.sin(a)*RIM_R))}
 const step=(h,b)=>{b.v.y-=G*h;b.p.addScaledVector(b.v,h);b.maxY=Math.max(b.maxY,b.p.y);
  for(const r of rimPts){const d=b.p.clone().sub(r),l=d.length();if(l<BALL_R+.01){const nrm=d.divideScalar(l||1);const vn=b.v.dot(nrm);if(vn<0){b.v.addScaledVector(nrm,-(1.55-GM.up('touch')*.03)*vn);b.v.multiplyScalar(.82-GM.up('touch')*.012)}b.p.copy(r).addScaledVector(nrm,BALL_R+.011);if(!b.touched)b.touched='rim';SND.rim()}}
  if(b.p.z-BALL_R<BOARD_Z&&b.v.z<0&&Math.abs(b.p.x)<.915&&b.p.y>RIM_H-.1&&b.p.y<RIM_H+.99){b.p.z=BOARD_Z+BALL_R;b.v.z*=-.62;b.v.x*=.9;if(!b.touched)b.touched='glass';SND.thud()}
  if(b.p.y<BALL_R){b.p.y=BALL_R;b.v.y*=-.76;b.v.x*=.85;b.v.z*=.85}
  if(!b.made&&b.prevY>RIM_H&&b.p.y<=RIM_H&&b.v.y<0&&Math.hypot(b.p.x,b.p.z)<RIM_R-BALL_R*.55+GM.up('touch')*.006){b.made=true;swish=1}
  b.prevY=b.p.y};
 S.focus=()=>camera.position.length()+1.5;S.pads([]);
 S.onFrame=(dt,t)=>{fans.update(t,dt);ribT.offset.x=(t*.04)%1;swish=Math.max(0,swish-dt*1.5);drawNet(t);if(duel)duel.frame(dt,t)};
 const O={S,scene,camera,GM,me,ball,fans,hud,step,physics:{swish(){swish=1}}};duel=GM.k==='one'?await (await import('./oneone.js')).play(O):await (await import('./halfcourt.js')).play({...O,men:trioOf(GM.L,GM.opp.i)});S.state=()=>duel.state();
 return {stop:()=>S.stop()}}
