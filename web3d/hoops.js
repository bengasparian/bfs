// Around the World (basketball, 3D): ten spots from the free-throw line out to the logo, one shot at each, worth more the
// further out you go (100 in all). A 2K-style shot meter: hold to rise into the jumper, slide to aim, let go at the top in the
// green. From Pro up there is a shot clock. Three makes in a row and you're ON FIRE: a bigger window and a bonus on every make.
// Real dimensions: a 10-foot rim 18 inches across, the free-throw line 15 feet from the backboard, the corner three at 22 feet.
import {offLegs} from './contact.js';
import {THREE,stage,lvD,player,setPose,crowd,seatMat,floorMat,canvasTex,noise,SND,clamp,lerp,ease,rand,myMan,mine,rival} from './core.js';
import {UPS} from './me.js';
import {choose,goalBar} from './modes.js';
import {trioOf} from './squad.js';
const G=9.81,RIM_H=3.048,RIM_R=.2286,BALL_R=.12,BOARD_Z=-.38;
const MK=v=>`${v} make${v===1?'':'s'}`,PT=v=>`${v} point${v===1?'':'s'}`;
// the career. set: where the shots come from (f free throw, s short, m mid-range, 3 three, c corner three, d deep three, l logo); clock: the
// shot clock in seconds; racks: a timed rack event (threes, the last ball of each rack counts double)
const EV=[
 {n:'Open gym',d:'Five easy looks to find your rhythm.',lv:0,set:'fssmm',g:[2,4,5]},
 {n:'Free-throw line',d:'Eight free throws. Nobody guarding you, no excuses.',lv:.1,set:'ffffffff',g:[4,6,8]},
 {n:'Mid-range game',d:'Seven jumpers from 15 feet or so, all over the floor.',lv:.15,set:'mmmmmmm',g:[3,5,7]},
 {n:'Corner pocket',d:'Six corner threes, the shortest three in the game.',lv:.2,set:'cccccc',g:[3,5,6]},
 {n:'Beat the clock',d:'Four seconds to start every shot.',lv:.25,set:'fsm3m3c',clock:4,g:[3,5,7]},
 {n:'Two racks',d:'Ten balls, 32 seconds. The last ball on each rack is worth two.',lv:.25,racks:2,time:32,unit:PT,g:[5,8,11]},
 {n:'Beyond the arc',d:'Eight threes, straightaway and on the wings.',lv:.35,set:'33333333',g:[4,6,8]},
 {n:'Road game',d:'A bit of everything with a six-second clock and a loud building.',lv:.45,set:'fm3c3dm3',clock:6,g:[4,6,8]},
 {n:'Deep range',d:'Everything from well behind the line. Fight the drift.',lv:.45,set:'dddddd',g:[2,4,6]},
 {n:'Three racks',d:'Fifteen balls in 44 seconds.',lv:.5,racks:3,time:44,unit:PT,g:[8,12,16]},
 {n:'Playoff shots',d:'Nine tough ones and a five-second clock.',lv:.6,set:'m3c3d3cdm',clock:5,g:[4,7,9]},
 {n:'The finals',d:'Ten shots, ending from the logo for the title.',lv:.75,set:'f3c3d3cddl',clock:6,g:[5,7,10]}];
const RIVALS=[['Dre Colton',13],['Kai Nomura',17],['Marcus Bell',20],['Luka Petrov',23],['Ray Santos',26]];   // made-up shooters for the contest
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
const TRIOHOW=['You are always the man with the ball, or the man guarding it. PASS goes to the teammate you point at, or to the most open one (he has the yellow tag). Hold PASS and one comes to set a screen: run your man into it.','Beat your man and somebody has to leave his own to stop you. That is when a teammate is open.','A ball you win goes back past the arc before you can score: dribble it out or pass it out.','Shots miss toward somebody. JUMP under the rebound as it comes down. On defense SWITCH takes another man.','Everything a man can do comes from his ratings, so the draft, the market and trades change how your club plays.'];
const ONEHOW=['With the ball: the stick dribbles. MOVE and the side away from the ball is a crossover (between the legs or behind the back at speed); the side the ball is on is a hesitation; toward the rim is a spin; away from it is a step back; nothing held is a pump fake.','The green on the shot meter is wide when you are open and shrinks when he gets a hand up. Beat him first, then shoot. Drive hard past him for a layup or a dunk.','On defense stay between him and the rim. JUMP as he shoots. STEAL when he dips to cross over and the ball drops low; a shoulder shake with the ball still high is a fake.'];
export async function start(el,done,hud,cfg){
 const S=await stage(el,{lens:{fall:.45,grade:[1.03,1,.96],con:1.08},bg:'#0b1020',bloom:.35,exposure:.82,fov:42,hfov:34,envI:.55,env:'arena',ground:'#8a6238'});const {scene,camera}=S;const mir=S.mirror();scene.fog=new THREE.Fog('#0b1020',18,46);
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
 const ribT=canvasTex(2048,64,(c,w,h)=>{c.fillStyle='#030712';c.fillRect(0,0,w,h);const g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,'#22d3ee');g.addColorStop(.5,'#ff4fd8');g.addColorStop(1,'#22d3ee');c.fillStyle=g;c.font='italic 900 46px "Barlow Condensed",Impact,sans-serif';c.textBaseline='middle';c.fillText('BFS  ·  AROUND THE WORLD  ·  BFS  ·  AROUND THE WORLD  ·',0,h/2+2)});ribT.wrapS=THREE.RepeatWrapping;ribT.repeat.set(2,1);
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
 const fireP=[];const fireM=new THREE.MeshBasicMaterial({color:'#ff7a18',transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false});
 for(let i=0;i<60;i++){const m=new THREE.Mesh(new THREE.SphereGeometry(.06,8,6),fireM.clone());m.visible=false;scene.add(m);fireP.push({m,l:0})}
 // the shooter
 const me=await myMan('basketball');scene.add(me.obj);me.play('idle');
 const _kh=new THREE.Vector3(0,2.08,0),_kp=a=>[a.obj.position,a.obj.position.clone().add(_kh)];S.keep=()=>[].concat(_kp(me)).filter(Boolean);   // keep the players on screen
 const GM=await choose(S,{id:'ft',season:{d:'Three on three for your club, to 21 or whoever leads after six minutes. Ones and twos, a twelve-second clock, then the playoffs.',how:TRIOHOW,keys:[['← → ↑ ↓','dribble, or slide on defense'],['Space','hold to shoot, or jump'],['Shift','a move, or reach for the steal'],['E','pass where you point, hold for a screen; on defense, switch man']]},sport:'Basketball',title:'Around the World',how:['Ten spots, a new set every game, from the free-throw line to way downtown: worth more the further out you go, and one MONEY SPOT is worth double.','Shot meter, 2K style: press and hold to rise into your jumper, slide left or right to aim (the dotted line shows the shot), and let go at the top, in the green.','Your aim drifts as you rise (more from deep): slide against it to keep the dotted line green on the rim.','Dead center is an EXCELLENT release. The green shrinks from deep and at higher levels. Three makes in a row and you are ON FIRE: a bigger green, a steadier aim and a bonus.'],keys:[['Space','hold to rise, let go in the green'],['← →','aim while you rise']],touch:'The SHOOT button works too: hold it with your right thumb and slide your left thumb to aim.',unit:MK,events:EV,
  up:UPS.ft,
  modes:[{k:'one',n:'One on one',d:'First to seven against five players, each better than the last. Dribble, shake him, shoot over him, then guard him.',unit:v=>v>=5?'Court champion':`${v} beaten`,how:ONEHOW,only:1},{k:'contest',n:'3-point contest',d:'Five racks, 25 balls, 70 seconds. The last ball on every rack counts double, and one rack is all money balls. The score to beat is 26.',unit:PT,how:['In the contest the next ball is ready while the last one is still in the air. Keep shooting.']},
   {k:'heat',n:'Heat check',d:'Keep shooting until you miss twice. Every make moves you further out, and past eight the green starts closing in.',unit:MK}],
  daily:r=>{const c='sm3cdm3c3'.split('');const set=Array.from({length:8},()=>c[Math.floor(r()*c.length)]).join(''),k=r()<.5?5:0;return {n:'Eight for the day',d:`The same eight spots for everybody${k?', with a five-second clock':''}.`,lv:.35,set,clock:k,g:[4,6,8]}}},cfg,c=>{S.stop();start(el,done,hud,c)},done);
 const ONE=GM.k==='one'||GM.k==='season';let duel=null;
 const LV=GM.lv,MO=GM.k,EVT=GM.ev,CL=MO==='classic',D=GM.D,CT=MO==='contest'?{racks:5,time:70}:EVT&&EVT.racks?EVT:null,rnd=GM.rnd,goal=goalBar(S,GM,{unit:MK});let misses=0;
 // the shot meter, 2K style: press and hold to rise into your jumper (the meter fills), slide left or right while you hold to
 // aim (the dotted line shows the shot), and let go at the top, in the green. The green is narrower from further out and at
 // higher levels; dead center is an EXCELLENT release that goes exactly down the dotted line. Early comes up short, late long.
 // he waits with the ball at his waist; holding the meter moves him through a real recorded jump shot (the dip, the rise, the
 // release at the top), and letting go plays the rest of it: the follow-through and the landing
 const HOLD={Spine:[0,1,.13],hR:[-.155,1.12,.34],hL:[.155,1.10,.33],eR:[-.7,-1,-.2],eL:[.7,-1,-.2],upR:[-1,.25,.1],upL:[1,.25,.1],gR:.18,gL:.18,RightUpLeg:[-.10,-1,.20],RightLeg:[0,-1,-.16],LeftUpLeg:[.10,-1,.24],LeftLeg:[0,-1,-.18]};
 const FOLLOW={Spine:[0,1,.04],RightArm:[-.25,-1,.12],RightForeArm:[-.1,-.8,.35],LeftArm:[.25,-1,.12],LeftForeArm:[.1,-.8,.35],RightUpLeg:[-.10,-1,.10],RightLeg:[0,-1,-.08],LeftUpLeg:[.10,-1,.12],LeftLeg:[0,-1,-.10]},hand0=new THREE.Vector3();
 // the recorded shots: a free throw at the line, a set shot in close, a jumper in the mid-range, more leg and more lift from deep
 const SHOTS={free:['freethrow',-.62,-.04,.7],set:['setshot',-.66,-.02,.7],mid:['jumper',-.66,-.10,.62],pull:['pullup',-.60,-.03,.62],deep:['jumper2',-.68,-.02,.62]};let SH=SHOTS.mid,dk=0,dkF=null;
 const pickShot=()=>{const d=dist(),s=spot();SH=CT?SHOTS.deep:s.x===0&&Math.abs(s.z-4.19)<.02?SHOTS.free:d<3?SHOTS.set:d>6.6?SHOTS[(n*7+Math.round(s.x*10))%3===0?'pull':'deep']:SHOTS[(n+Math.round(Math.abs(s.x)*10))%2?'mid':'pull']};
   // [move, where it starts, where the ball leaves his hand (seconds before its key moment), how long he holds the follow-through]
 let n=0,pts=0,made_=0,streak=0,phase='aim',shot=null,res=null,resT=0,drag=null;
 const onFire=()=>streak>=3;
 // a different set of ten spots every game (free throw first, a deep one last), each worth more the further out it is, and one
 // MONEY SPOT worth double: so no two games play the same
 const side=a=>Math.abs(a)<.18?'':a<0?'Left ':'Right ';
 const ring=(r,lo,hi,nm)=>{const a=(rnd()<.5?-1:1)*GM.rand(lo,hi);const corner=r>6.6&&Math.abs(a)>1.15;const R=corner?6.65:r;let x=R*Math.sin(a),z=Math.max(.55,R*Math.cos(a));
  const lab=corner?'corner three':nm+(Math.abs(a)>1.0?' baseline':Math.abs(a)>.45?' wing':' top');return {n:(side(a)+lab).replace(/^./,c=>c.toUpperCase()),x,z}};
 // the other modes build their own list: a career event's set, the contest's racks, or one shot further out after every make
 const SP={f:()=>({n:'Free throw',x:0,z:4.19}),s:()=>ring(GM.rand(1.9,2.7),.3,1.2,'short'),m:()=>ring(GM.rand(4.5,5.4),.1,1.3,'mid-range'),3:()=>ring(7.35,0,.95,'three'),c:()=>ring(7.3,1.3,1.45,'three'),d:()=>ring(GM.rand(8.5,9.5),0,.7,'deep three'),l:()=>({n:'From the logo',x:0,z:12.7})};
 const heat=k=>k===0?SP.f():k<3?SP.m():k<6?SP[3]():k<8?SP.c():k<12?SP.d():ring(Math.min(12.7,9.4+(k-11)*.35),0,.4,'way downtown');
 const RACK=k=>{const a=[-1.4,-.72,0,.72,1.4][k],R=Math.abs(a)>1.2?6.72:7.42;return {x:R*Math.sin(a),z:Math.max(.55,R*Math.cos(a))}},RN=['Left corner','Left wing','Top of the arc','Right wing','Right corner'];
 const racks=CT?(CT.racks===5?[0,1,2,3,4]:CT.racks===3?[1,2,3]:[1,3]):[];
 const RUN=CT?racks.flatMap((k,q)=>[0,1,2,3,4].map(b=>({...RACK(k),n:`${RN[k]} · ball ${b+1}`,rack:q,ball:b,money:b===4||CT.racks===5&&k===2,v:b===4||CT.racks===5&&k===2?2:1}))):MO==='heat'?[heat(0)]:EVT?EVT.set.split('').map(c=>SP[c]()):[{n:'Free throw',x:0,z:4.19},ring(1.9,.3,1.2,'short'),ring(2.6,.2,1.3,'short'),ring(4.6,.1,1.3,'mid-range'),ring(5.2,.2,1.3,'mid-range'),
  ring(7.3,0,1.4,'three'),ring(7.3,0,1.4,'three'),ring(7.3,.3,1.45,'three'),ring(GM.rand(8.6,9.6),0,.7,'deep three'),rnd()<.5?{n:'From the logo',x:0,z:12.7}:ring(GM.rand(10.5,11.5),0,.45,'way downtown')];
 if(!CT)RUN.forEach(q=>{const d=Math.hypot(q.x,q.z);q.v=CL?Math.round(5+d*.95):1});
 if(CL){const m=3+Math.floor(rnd()*6);RUN[m].v*=2;RUN[m].money=true;RUN[m].n='Money spot: '+RUN[m].n.toLowerCase()}
 const N=()=>MO==='heat'?1e9:RUN.length,spot=()=>RUN[Math.min(n,RUN.length-1)],dist=()=>Math.hypot(spot().x,spot().z);
 const _f0=new THREE.Vector3(),_f1=new THREE.Vector3(),GC=.9;                                                                     // where the green sits on the meter (the top of the jump)
 const HOT=()=>MO==='heat'?Math.max(0,made_-8):0;      // Heat check: past eight makes the green closes in and the drift grows with every one, so nobody shoots forever
 const zoneW=()=>{const d=dist();return clamp(.078-d*.0034,.028,.072)*(1-D*.5)*(D<.15?1.3:1)*(onFire()?1.35:1)*(1+GM.up('rel')*.055)/(1+HOT()*.06)};   // half-width of the green: smaller from deep and at higher levels
 const chg=S.charge({fill:.62,label:'RELEASE'});S.arc(chg,()=>[_f0.copy(me.obj.position),_f1.copy(me.obj.position).setY(me.obj.position.y+1.98)]);const setZones=()=>{const w=zoneW();chg.zones([[GC-w,GC+w,'green'],[GC-w-.06,GC-w,'amber'],[GC+w,GC+w+.06,'amber'],[1.06,1.15,'red']])};
 const tick=()=>{hud(CT?`Ball ${Math.min(n+1,N())}/${N()} · ${pts} pts`:MO==='heat'?`${made_} made`:`Spot ${Math.min(n+1,N())}/${N()} · ${CL?pts+' pts':made_+' made'}`);S.board({style:'nba',t:[{n:'BFS',v:CT||CL?pts:made_,c:mine('basketball').c1}],c:[MO==='heat'?`${2-misses} miss${misses===1?'':'es'} left`:CT?`Ball ${Math.min(n+1,N())}/${N()}`:`Shot ${Math.min(n+1,N())}/${N()}`,[spot().n,'hi'],CL?`${spot().v} pts`:spot().money?['Money ball','gold']:null,onFire()?['On fire','hot']:null]});goal(CT?pts:made_);if(CL)GM.say(Math.min(GM.on?200:100,pts))};
 // from Pro up there's a shot clock: start your jumper before it runs out or the spot is gone
 const violation=()=>{if(phase!=='aim'||drag)return;streak=0;S.combo(0);SND.buzz?SND.buzz():SND.groan();S.call('SHOT CLOCK','bad','No shot, no points');phase='late';misses++;setTimeout(()=>{if(!S.alive)return;n++;if(n>=N()){finish();return}phase='aim';place()},1300)};
 const SC=()=>EVT?EVT.clock||0:CT||MO==='heat'?0:D>0?lerp(10,5,D):0;
 const place=()=>{const s=spot();me.obj.position.set(s.x,0,s.z);me.obj.rotation.set(0,Math.atan2(-s.x,-s.z),0);pickShot();me.moveOut(.3);me.rate=9;setPose(me,HOLD,1);me.play('idle');dk=CT||SH===SHOTS.free&&n>0?0:1;if(dk){me.gait('dribstand',0,{fade:.3});dkF=null}
  const back=new THREE.Vector3(s.x,0,s.z).normalize();if(back.lengthSq()<.01)back.set(0,0,1);
  // over his shoulder, as close as the screen allows with him and the whole rim and backboard in view
  if(!S.frameShot(new THREE.Vector3(s.x,0,s.z),[new THREE.Vector3(0,RIM_H,0),new THREE.Vector3(0,RIM_H+1.15,-.3)],{side:s.x<0?.55:-.55,look:.42,hmin:2.4,hmax:4.4,high:1,box:[-9.4,9.4,-1.2,16.5],angs:[0,.3,-.3,.6,-.6,.9,-.9,1.2,-1.2,1.5,-1.5]})){camera.position.set(clamp(s.x+back.x*3.2+(s.x<0?.9:-.9)*(Math.abs(s.x)>3?1:.4),-9.4,9.4),2.65,clamp(s.z+back.z*3.2+.6,-1.2,16.5));camera.lookAt(0,RIM_H-.25,0)}
  {const d=Math.hypot(s.x,s.z)||1;ball.position.set(s.x*(1-.36/d),1.05,s.z*(1-.36/d))}shot=null;res=null;setZones();tick();drawGuide(0);
  if(SC())S.clock(SC(),violation,'SHOT CLOCK');
  S.tip(n===0&&(CL||GM.i===0)?'Hold to rise · slide to aim · let go at the top, in the green':'')};
 const GN=48,gP=new Float32Array(GN*3),guide=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(gP,3)),new THREE.PointsMaterial({color:'#ffffff',size:.05,transparent:true,opacity:.85,depthWrite:false}));guide.visible=false;guide.frustumCulled=false;scene.add(guide);
 const yawOf=(p,d)=>clamp(d.y0+(d.x0==null?0:(p.x-d.x0)/p.w*.16*(p.w>p.h*1.2?1.8:1)),-.16,.16);   // on a wide screen a thumb still only has to move an inch or so
 // the sway (like a real jumper drifting): once you start to rise, your aim drifts side to side, more from deep and at higher
 // levels. Slide against it to keep the dotted line on the rim: what counts is where it points when you let go.
 const swayAmp=()=>(.006+dist()*.0016)*(1+D*1.4)*(onFire()?.6:1)*(1-GM.up('range')*.08)*(1+HOT()*.03),swayHz=()=>.55+D*.35;
 const sway=d=>{const u=S.t-d.t0;return swayAmp()*(Math.sin(u*swayHz()*Math.PI*2+d.ph)+.45*Math.sin(u*swayHz()*4.1+d.ph*2))*Math.min(1,u*4)};
 const AIMTOL=()=>Math.min(.010+.006*(1-D),.12/Math.max(4,dist()));               // how far off line still drops (radians): never more than the rim allows from this spot
 const drawGuide=yaw=>{const L=launchOf(0,yaw);const q=L.p.clone(),v=L.v.clone();const show=Math.round(GN*(1-D*.55));let n_=0;
  for(let k=0;k<GN;k++){for(let s=0;s<3;s++){v.y-=G*.012;q.addScaledVector(v,.012)}if(k<show&&q.y>0){gP.set([q.x,q.y,q.z],k*3);n_=k+1}}guide.geometry.setDrawRange(0,n_);guide.geometry.attributes.position.needsUpdate=true;guide.visible=true;
  guide.material.color.set(Math.abs(yaw)<AIMTOL()?'#4ade80':'#ffffff')};   // green: lined up on the rim
 const rise=x0=>{if(phase!=='aim'||drag)return;if(!CT)S.clock(0);drag={x0,y0:0,btn:x0==null,yaw:0,t0:S.t,ph:rand(0,6.28)};chg.start();dk=0;setPose(me,HOLD,1);me.move(SH[0],{at:SH[1],rate:0,hold:true,root:.2,fade:.16});SND.tone&&SND.tone(220,.04,.04)};
 S.onDown=p=>{if(drag){if(drag.btn){drag.x0=p.x;drag.y0=drag.yaw}}else rise(p.x)};
 S.act={down:()=>rise(null),up:()=>{if(drag&&drag.btn)letGo()}};S.pads([{a:'act',label:'SHOOT'}]);S.stick(true,1);
 S.onMove=(p,path)=>{if(!drag||drag.x0==null)return;drag.yaw=yawOf(p,drag)};
 S.onUp=()=>{if(!drag)return;if(drag.btn){drag.x0=null;drag.y0=drag.yaw;return}letGo()};
 const letGo=()=>{const d=drag;drag=null;const v=chg.stop();guide.visible=false;const aimErr=d.yaw+sway(d);
  if(S.t-d.t0<.1){me.moveOut(.2);S.tip('Hold to rise into the shot, then let go at the top');if(SC())S.clock(SC()*.6,violation,'SHOT CLOCK');return}
  const w=zoneW(),err=v-GC;let tier,txt,sub='';
  if(Math.abs(err)<=w*.35){tier='perfect';txt='EXCELLENT RELEASE'}
  else if(Math.abs(err)<=w){tier='good';txt=err<0?'SLIGHTLY EARLY':'SLIGHTLY LATE';sub='Still green'}
  else if(Math.abs(err)<=w+.06){tier='ok';txt=err<0?'EARLY':'LATE'}
  else{tier='bad';txt=err<0?'VERY EARLY':'VERY LATE'}
  // the aim: off line by more than the tolerance and an excellent release drops a grade (and the ball goes where it pointed)
  const offLine=Math.abs(aimErr)>AIMTOL();if(offLine&&tier==='perfect'){tier='good'}
  S.read([['Timing',Math.abs(err)<=w*.35?'Excellent':((Math.abs(err)<=w?'slightly ':Math.abs(err)>w+.06?'very ':'')+(err<0?'early':'late')).replace(/^./,c=>c.toUpperCase()),Math.abs(err)<=w?'good':Math.abs(err)<=w+.06?'ok':'bad'],['Aim',offLine?(aimErr<0?'Pulled left':'Pushed right'):'On line',offLine?'bad':'good'],['Distance',`${Math.round(dist()*3.281)} ft`]],{title:'Shot',bar:err/.2,green:w/.2});
  S.grade(offLine&&(tier==='perfect'||tier==='good')?(aimErr<0?'GOOD RELEASE, PULLED LEFT':'GOOD RELEASE, PUSHED RIGHT'):txt,offLine&&tier==='good'?'ok':tier,sub||(offLine?'Slide against the drift to stay on line':`Release ${Math.round(clamp(100-Math.abs(err)/.25*100,0,100))}%`));
  // inside the green the shot follows the guide (a whisker off unless EXCELLENT); outside it comes up short or long
  // a green release on line is a make, every time: no hidden luck. Outside the green the miss follows the error exactly
  const e=tier==='perfect'?0:tier==='good'?err*.05:err*.55;
  shoot(e,offLine?aimErr:aimErr*.5,tier)};
 // the launch: e is the release error (0 = the arc that drops through the middle of the rim)
 const launchOf=(e,yaw)=>{const s=spot();
  const from=new THREE.Vector3(s.x,2.5,s.z).add(new THREE.Vector3(-s.x,0,-s.z).normalize().multiplyScalar(.25));
  const R=Math.hypot(from.x,from.z),H=RIM_H-from.y,th=(R>9?46:R>5.5?50:53)*Math.PI/180;
  const vNeed=Math.sqrt(G*R*R/(2*Math.cos(th)**2*(R*Math.tan(th)-H)));
  const v=vNeed*(1+e);const dir=Math.atan2(-from.x,-from.z)-yaw;   // sliding right turns the shot to the right on screen
  return {p:from,v:new THREE.Vector3(Math.sin(dir)*Math.cos(th)*v,Math.sin(th)*v,Math.cos(dir)*Math.cos(th)*v)}};
 const shoot=(e,yaw,tier)=>{const L=launchOf(e,yaw);
  shot={p:L.p.clone(),v:L.v.clone(),t:0,touched:null,made:false,maxY:L.p.y,perfect:tier==='perfect',tier};
  if(!me.mv||me.mv.out)me.move(SH[0],{at:SH[2]-.02,root:.2,fade:.05,end:SH[3]});else{me.mv.rate=1;me.mv.hold=false;me.mv.end=me.mv.m.key/me.mv.m.fps+SH[3]}me.mv.fade=.22;setPose(me,FOLLOW,1);phase='fly';hand0.copy(ball.position);if(CT){flyRack();return}SND.swish&&SND.tone(300,.06,.08);S.tip('')};
 // the contest: a rack of balls beside him; each shot flies on its own while he reaches for the next one
 const MB=new THREE.MeshStandardMaterial({map:canvasTex(512,256,(c,w,h)=>{c.fillStyle='#ff4fd8';c.fillRect(0,0,w,h);c.fillStyle='#f8fafc';c.fillRect(w/4,0,w/4,h);c.fillRect(3*w/4,0,w/4,h);noise(c,w,h,.1,9000,'40,20,60');seams(c,w,h,'#17110d',5)}),bumpMap:bh,bumpScale:1.2,roughness:.6}),AIR=[];let readyT=0,over_=false;
 const rackG=new THREE.Group(),rballs=[];if(CT){const m=new THREE.MeshStandardMaterial({color:'#cbd5e1',metalness:.8,roughness:.3});for(const [y,z] of [[.84,-.1],[.84,.1]]){const b=new THREE.Mesh(new THREE.CylinderGeometry(.013,.013,1.3,8),m);b.rotation.z=Math.PI/2;b.position.set(0,y,z);rackG.add(b)}
  for(const x of [-.62,.62])for(const z of [-.14,.14]){const b=new THREE.Mesh(new THREE.CylinderGeometry(.016,.016,.9,8),m);b.position.set(x,.44,z);b.castShadow=true;rackG.add(b)}for(let k=0;k<5;k++){const b=new THREE.Mesh(ball.geometry,ball.material);b.position.set(-.5+k*.25,.935,0);b.castShadow=true;rackG.add(b);rballs.push(b)}scene.add(rackG)}
 const setRack=()=>{const s=spot(),a=Math.atan2(-s.x,-s.z);rackG.position.set(s.x+Math.cos(a)*.95,0,s.z-Math.sin(a)*.95);rackG.rotation.y=a+Math.PI/2;rballs.forEach((b,k)=>{b.visible=k>s.ball;b.material=RUN[s.rack*5+k].money?MB:ball0});ball.material=s.money?MB:ball0},ball0=ball.material;
 const flyRack=()=>{const m=ball.clone();scene.add(m);shot.m=m;shot.h0=hand0.clone();shot.v_=spot().v;AIR.push(shot);shot=null;ball.visible=false;const was=spot().rack;n++;if(n>=N()){phase='last';return}phase='reload';readyT=S.t+(spot().rack===was?.62:1.35);tick()};
 const rackFrame=(dt,t)=>{for(let q=AIR.length-1;q>=0;q--){const b=AIR[q];b.t+=dt;for(let k=0;k<8;k++)step(dt/8,b);const k=clamp(b.t/.16,0,1);b.m.position.lerpVectors(b.h0,b.p,k*k*(3-2*k));b.m.rotation.x-=dt*12;
   if(b.made&&!b.paid){b.paid=1;made_++;streak++;pts+=b.v_;SND.cheer(.5);fans.cheer(.5);S.pop('+'+b.v_,new THREE.Vector3(0,RIM_H+.4,0),b.v_>1?'gold':'good');tick()}
   if(!b.made&&!b.missd&&(b.p.y<2.4&&b.v.y<0&&b.t>.5)){b.missd=1;streak=0}
   if(b.t>2.6||b.made&&b.p.y<.6){scene.remove(b.m);AIR.splice(q,1)}}
  if(phase==='reload'&&t>=readyT){phase='aim';const mv=spot().ball===0;ball.visible=true;if(mv)place();else{me.moveOut(.16);me.rate=16;setPose(me,HOLD,1);me.play('idle');shot=null;setZones();tick()}setRack()}
  if((phase==='last'||over_)&&!AIR.length&&phase!=='done')finish()};
 if(!ONE)S.tag(()=>phase==='done'?null:_f0.copy(me.obj.position).setY(0),{n:'30 CARTER',c:'#38bdf8'});
 if(!ONE)place();if(CT){setRack();S.clock(CT.time,()=>{over_=true;if(drag){drag=null;chg.stop();guide.visible=false}phase='last';S.call('TIME!','bad','')},'SECONDS')}
 if(!ONE)S.call(CT?'GO!':spot().n.toUpperCase(),'gold',CL?'Ten spots. One shot each.':CT?`${N()} balls, ${CT.time} seconds`:MO==='heat'?'Two misses and it is over':EVT.n);
 const rimPts=[];for(let i=0;i<36;i++){const a=i/36*Math.PI*2;rimPts.push(new THREE.Vector3(Math.cos(a)*RIM_R,RIM_H,Math.sin(a)*RIM_R))}
 const step=(h,b=shot)=>{b.v.y-=G*h;b.p.addScaledVector(b.v,h);b.maxY=Math.max(b.maxY,b.p.y);
  for(const r of rimPts){const d=b.p.clone().sub(r),l=d.length();if(l<BALL_R+.01){const nrm=d.divideScalar(l||1);const vn=b.v.dot(nrm);if(vn<0){b.v.addScaledVector(nrm,-(1.55-GM.up('touch')*.03)*vn);b.v.multiplyScalar(.82-GM.up('touch')*.012)}b.p.copy(r).addScaledVector(nrm,BALL_R+.011);if(!b.touched)b.touched='rim';SND.rim()}}
  if(b.p.z-BALL_R<BOARD_Z&&b.v.z<0&&Math.abs(b.p.x)<.915&&b.p.y>RIM_H-.1&&b.p.y<RIM_H+.99){b.p.z=BOARD_Z+BALL_R;b.v.z*=-.62;b.v.x*=.9;if(!b.touched)b.touched='glass';SND.thud()}
  if(b.p.y<BALL_R){b.p.y=BALL_R;b.v.y*=-.68;b.v.x*=.85;b.v.z*=.85}
  const prevAbove=b.prevY>RIM_H,below=b.p.y<=RIM_H;const hd=Math.hypot(b.p.x,b.p.z);
  if(!b.made&&prevAbove&&below&&b.v.y<0&&hd<RIM_R-BALL_R*.55+(onFire()?.035:0)+GM.up('touch')*.006){b.made=true;swish=1}
  b.prevY=b.p.y};
 const _hl=new THREE.Vector3(),_hr=new THREE.Vector3(),_fw=new THREE.Vector3();
 S.focus=()=>camera.position.length()+1.5;
 S.onFrame=(dt,t)=>{
  if(ONE){fans.update(t,dt);ribT.offset.x=(t*.04)%1;swish=Math.max(0,swish-dt*1.5);drawNet(t);if(duel)duel.frame(dt,t);return}
  if(drag){const ax=S.axis().x;if(ax){drag.yaw=clamp(drag.yaw+ax*dt*.085,-.16,.16);if(drag.x0==null)drag.y0=drag.yaw}drawGuide(drag.yaw+sway(drag));if(me.mv&&!me.mv.out)me.mv.t=me.mv.m.key/me.mv.m.fps+lerp(SH[1],SH[2],ease(clamp(chg.value/GC,0,1)))+Math.max(0,chg.value-GC)*.5}
  me.update(dt);
  if(!shot){me.bones.LeftHandMiddle1.getWorldPosition(_hl);me.bones.RightHandMiddle1.getWorldPosition(_hr);_fw.set(-spot().x,0,-spot().z).normalize();const up=drag?clamp(chg.value/GC,0,1):0;   // the ball sits between his hands, and rolls up onto the shooting hand as he rises
   if(dk&&!drag&&me.mv&&me.mv.loop){dkF=me.dribble(ball,dt,dkF)}else{_hl.lerp(_hr,.5+.22*up).addScaledVector(_fw,.05+.03*up);_hl.y+=.03+.09*up;ball.position.lerp(_hl,1-Math.exp(-dt*(drag?40:20)));offLegs(me,ball.position,.115)}}
  fans.update(t,dt);ribT.offset.x=(t*.04)%1;swish=Math.max(0,swish-dt*1.5);drawNet(t);
  if(window.__bfs3dAuto&&phase==='aim'&&!shot){if(!drag)rise(null);else if(chg.value>=GC){drag.yaw=-sway(drag);letGo()}}   // test hook: a perfect release, every time
  if(CT)rackFrame(dt,t);
  if(shot){shot.t+=dt;for(let k=0;k<8;k++)step(dt/8);{const k=clamp(shot.t/.16,0,1);ball.position.lerpVectors(hand0,shot.p,k*k*(3-2*k))}ball.rotation.x-=dt*12;
   if(onFire()){const f=fireP.find(q=>q.l<=0);if(f){f.l=.5;f.m.position.copy(shot.p);f.m.visible=true}}
   // the camera follows the ball toward the rim
   // the camera drifts a little with the ball, from the framed shot (so the shooter stays in the picture the whole way)
   {const L=S._look;if(L)camera.lookAt(lerp(L.x,shot.p.x,.12),lerp(L.y,shot.p.y,.12),lerp(L.z,shot.p.z,.12));else camera.lookAt(lerp(0,shot.p.x,.3),lerp(RIM_H-.25,shot.p.y,.25),lerp(0,shot.p.z,.3))}
   if(!res&&(shot.made&&shot.p.y<1.6||shot.t>3.2||(!shot.made&&shot.p.y<.5&&shot.t>.6))){res=1;resT=t;const s=spot();
    if(shot.made){made_++;streak++;S.combo(streak,streak>=3?2:1);S.haptic([25,30,50]);let v=CL?s.v+(streak>3?2:0):0;if(v)S.pop('+'+v,new THREE.Vector3(0,RIM_H+.4,0),'good');pts+=v;SND.cheer(.9);fans.cheer(.8);
     const big=!shot.touched?'SWISH!':shot.touched==='glass'?'OFF THE GLASS':'BUCKET';S.call(big,'good',(v?`+${v}`:`${made_} made`)+(streak===3?' · ON FIRE!':streak>3&&CL?' · on fire bonus':''));if(streak===3)S.confetti(new THREE.Vector3(0,RIM_H,0),120,['#ff7a18','#facc15','#ffffff']);
     if(CL&&s.v>=12||!shot.touched)S.slowmo(.45,.5)}
    else{const wasOnFire=onFire();streak=0;misses++;S.combo(0);SND.groan();const short=shot.touched?false:Math.hypot(shot.p.x,shot.p.z)>Math.hypot(s.x,s.z)*.6&&shot.p.z>0;
     S.call(shot.touched==='rim'?'RIMMED OUT':short?'SHORT':'LONG','bad',(wasOnFire?'Fire\'s out. ':'')+(shot.perfect?'Caught the rim: watch the drift':shot.tier==='good'?'Green, but it rimmed':'Let go at the top, in the green'))}tick()}
   if(res&&t-resT>1.5){if(!S.again(!shot.made)){n++;if(MO==='heat'){RUN[n]=heat(made_);RUN[n].v=1}}if(n>=N()||MO==='heat'&&misses>1){finish();return}phase='aim';place()}}
  fireP.forEach(f=>{if(f.l>0){f.l-=dt;f.m.position.y+=dt*.6;f.m.scale.setScalar(f.l*2);f.m.material.opacity=f.l*1.6;if(f.l<=0)f.m.visible=false}})};
 const finish=()=>{if(phase==='done')return;phase='done';S.clock(0);me.moveOut(.3);setPose(me,made_>=(N()<1e9?N():9)*.7?'celebrate':FOLLOW,1);setTimeout(()=>{const beat=RIVALS.filter(q=>pts>q[1]).length;
  GM.finish(CL?Math.min(GM.on?200:100,pts):CT?pts:made_,CL?`${made_} of 10 spots made around the world${made_===10?'. Perfect.':'.'}`:MO==='contest'?`${made_} of 25 balls. ${beat===RIVALS.length?'You won the contest.':`That is place ${RIVALS.length+1-beat} of ${RIVALS.length+1}: ${RIVALS[beat][0]} scored ${RIVALS[beat][1]}.`}`:CT?`${made_} of ${N()} balls.`:MO==='heat'?`${made_} makes before the second miss.`:`${made_} of ${N()} made${made_===N()?'. Perfect.':'.'}`)},1200)};
 if(ONE){guide.visible=false;S.pads([]);const O={S,scene,camera,GM,me,ball,fans,goal,hud,step,physics:{swish(){swish=1}}};duel=GM.k==='season'?await (await import('./halfcourt.js')).play({...O,men:trioOf(GM.L,GM.opp.i)}):await (await import('./oneone.js')).play(O);S.state=()=>duel.state()}
 return {stop:()=>S.stop()}}
