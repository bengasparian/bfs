// BFS Boxing: the 3D side. ring.js has the rules, the punches and the computer's brain; this file puts two men, a referee and a crowd round
// them. Punches are recorded ones (assets3d/moves_boxing.json); the feet stay where they are set down, the glove is taken to the spot the rules
// say it hits, heads and chests are moved by the momentum of the punch, and a man who is knocked out falls by physics (ragdoll.js).
import {THREE,stage,player,setPose,crowd,seatMat,canvasTex,noise,SND,clamp,lerp,ease,rand} from './core.js';
import {choose,goalBar} from './modes.js';
import * as R from './ring.js';
import {handTo,footTo,readNow,selfContact} from './contact.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),H=Math.hypot,PTS=n=>`${n} point${n===1?'':'s'}`,cnt=(a,b=a+'s')=>n=>`${n} ${n===1?a:b}`;
const clock=s=>`${Math.floor(Math.max(0,s)/60)}:${String(Math.floor(Math.max(0,s)%60)).padStart(2,'0')}`;
// the men you can meet: made up, like every team in these games
const FOES=[{n:'Marlow',c:['#b91c1c','#111827'],g:'#b3121d',s:0,tone:3},{n:'Okafor',c:['#111827','#facc15'],g:'#15181d',s:1,tone:0},{n:'Reyes',c:['#047857','#f8fafc'],g:'#b3121d',s:2,tone:6},{n:'Castellane',c:['#6d28d9','#f8fafc'],g:'#e8e8e4',s:3,tone:5},{n:'Dufresne',c:['#e2e8f0','#b91c1c'],g:'#b3121d',s:0,tone:1},{n:'Petrovic',c:['#ea580c','#111827'],g:'#15181d',s:1,tone:4}];
const EV=[
 {n:'Four punches',d:'Learn your range against a careful man. One round, scored on what you land.',g:[14,26,40],lv:.0,r:1,s:0,t:'pts'},
 {n:'Stick the jab',d:'Land jabs. Nothing else counts tonight.',g:[6,11,17],lv:.05,r:1,s:1,t:'jab',unit:cnt('jab')},
 {n:'First decision',d:'Three rounds with a boxer who knows how to move.',g:[35,55,72],lv:.15,r:3,s:0,t:'pts'},
 {n:'Downstairs',d:'Take his legs away: clean punches to the body.',g:[5,10,16],lv:.2,r:2,s:3,t:'body',unit:cnt('body punch','body punches')},
 {n:'Make him miss',d:'Slip, duck and lean away. Every punch you make miss counts.',g:[3,7,12],lv:.25,r:2,s:2,t:'slip',unit:cnt('miss','misses')},
 {n:'The puncher',d:'One good right hand from him and it is over. Three rounds.',g:[35,58,76],lv:.4,r:3,s:1,t:'pts'},
 {n:'On the counter',d:'Hit him while he is throwing. Only counters score.',g:[2,5,9],lv:.4,r:2,s:2,t:'ctr',unit:cnt('counter')},
 {n:'No respect',d:'Put him down as many times as you can in three rounds.',g:[1,2,3],lv:.4,r:3,s:0,t:'kd',unit:cnt('knockdown')},
 {n:'The swarmer',d:'He never stops coming. Three rounds, and mind your breath.',g:[35,58,78],lv:.6,r:3,s:2,t:'pts'},
 {n:'Tired legs',d:'You start with half your wind gone.',g:[30,52,72],lv:.6,r:3,s:0,t:'pts',tired:.5},
 {n:'Chess match',d:'A counter puncher who waits for your mistake.',g:[35,58,78],lv:.75,r:3,s:3,t:'pts'},
 {n:'Main event',d:'Four rounds with the champion.',g:[30,58,80],lv:.9,r:4,s:3,t:'pts'}];
const HOW=['Three rounds, or less. A knockout pays most, then a win on the cards, and every clean punch counts.','You always face him. Move in and out to find your range: straight punches reach furthest, hooks and uppercuts need you close.','Punches are thrown with your weight behind them, so a miss leaves you open and costs more breath than a hit. Throw in twos and threes, not all night.','Hold BLOCK to take punches on your gloves. Push a direction while you hold it to slip, duck or lean back, then hit him before his hand is home: a counter hurts most.','Body punches take his wind and bring his hands down. The green bar is breath: with none left you are slow, and your punches have nothing on them.','Knocked down? Stop the needle in the green to get up before ten. It takes more tries every time. Three knockdowns in a round and it is stopped.'];
const KEYS=[['← → ↑ ↓','move'],['J','jab'],['K','right hand'],['L','hook'],['I','uppercut'],['Shift','hold: to the body'],['Space','hold: block'],['Space ↑ → ↓ ←','slip, slip, duck, lean back']];
const MENU={id:'bx',sport:'Boxing',title:'Title Fight',how:HOW,keys:KEYS,touch:'Left thumb moves. Hold BODY and punch to go downstairs. Hold BLOCK and push a way to slip.',unit:PTS,events:EV,
 up:[{k:'pw',n:'Power',d:'Heavier hands'},{k:'sp',n:'Hand speed',d:'Quicker punches and feet'},{k:'chin',n:'Chin',d:'Takes a better shot'},{k:'eng',n:'Engine',d:'More breath, and it comes back sooner'}],
 modes:[{k:'gaunt',n:'Gauntlet',d:'One round with each man, one after another, each better than the last. How many can you beat?',unit:cnt('win'),how:['You keep the damage from one man to the next, with only a short rest.']}],
 daily:r=>{const e=EV[2+Math.floor(r()*10)],s=Math.floor(r()*4);return {...e,n:'Daily: '+e.n,s}}};
export async function start(el,done,hud,cfg){
 const S=await stage(el,{lens:{fall:.62,grade:[1.02,1,.97],con:1.08,sat:1.04},bg:'#030409',bloom:.34,exposure:.84,fov:30,hfov:30,envI:.42,env:'arena',ground:'#8b93a0'});const {scene,camera}=S;scene.fog=new THREE.Fog('#030409',16,46);
 // ---------------------------------------------------------------- the ring: canvas, apron, four posts, four ropes a side that give when he leans on them
 const RP=3.05,canv=canvasTex(1536,1536,(c,w,h)=>{const g=c.createRadialGradient(w/2,h/2,w*.05,w/2,h/2,w*.72);g.addColorStop(0,'#d5dae0');g.addColorStop(1,'#b9c0c9');c.fillStyle=g;c.fillRect(0,0,w,h);noise(c,w,h,.05,90000,'70,80,95');
  c.save();c.translate(w/2,h/2);c.strokeStyle='rgba(30,58,138,.80)';c.lineWidth=16;c.beginPath();c.arc(0,0,w*.165,0,7);c.stroke();c.lineWidth=5;c.beginPath();c.arc(0,0,w*.182,0,7);c.stroke();c.font=`italic 900 ${w*.15}px "Barlow Condensed",Impact,sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillStyle='rgba(30,58,138,.82)';c.fillText('BFS',0,8);c.restore();
  for(const [x,y,a] of [[.5,.16,0],[.5,.84,Math.PI]]){c.save();c.translate(w*x,h*y);c.rotate(a);c.font=`800 ${w*.052}px "Barlow Condensed",Impact,sans-serif`;c.textAlign='center';c.fillStyle='rgba(153,27,27,.72)';c.fillText('BFS BOXING',0,0);c.restore()}
  for(let k=0;k<420;k++){c.strokeStyle=`rgba(40,44,54,${Math.random()*.12})`;c.lineWidth=1+Math.random()*5;const x=w*(.5+(Math.random()-.5)*.8),y=h*(.5+(Math.random()-.5)*.8),a=Math.random()*6.3,l=10+Math.random()*50;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+Math.cos(a)*l*.5+6,y+Math.sin(a)*l*.5,x+Math.cos(a)*l,y+Math.sin(a)*l);c.stroke()}
  for(let k=0;k<26;k++){const x=w*Math.random(),y=h*Math.random(),r=8+Math.random()*34,q=c.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,'rgba(90,86,80,.13)');q.addColorStop(1,'rgba(90,86,80,0)');c.fillStyle=q;c.fillRect(x-r,y-r,2*r,2*r)}},{});
 const weave=canvasTex(256,256,(c,w,h)=>{c.fillStyle='#808080';c.fillRect(0,0,w,h);for(let y=0;y<h;y+=4)for(let x=0;x<w;x+=4){c.fillStyle=(x/4+y/4)%2?'#8e8e8e':'#727272';c.fillRect(x,y,4,4)}},{});weave.wrapS=weave.wrapT=THREE.RepeatWrapping;weave.repeat.set(42,42);weave.colorSpace=THREE.NoColorSpace;
 const cm=new THREE.Mesh(new THREE.PlaneGeometry(7.5,7.5),new THREE.MeshStandardMaterial({map:canv,bumpMap:weave,bumpScale:.6,roughness:.88}));cm.rotation.x=-Math.PI/2;cm.receiveShadow=true;scene.add(cm);
 const skirtT=canvasTex(1024,128,(c,w,h)=>{c.fillStyle='#10245c';c.fillRect(0,0,w,h);c.fillStyle='#facc15';c.fillRect(0,0,w,8);c.font='italic 900 74px "Barlow Condensed",Impact,sans-serif';c.textAlign='center';c.fillStyle='#e8edf5';for(const x of [.17,.5,.83])c.fillText(x===.5?'BFS BOXING':'BFS',w*x,90);const g=c.createLinearGradient(0,0,0,h);g.addColorStop(.5,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.55)');c.fillStyle=g;c.fillRect(0,0,w,h)},{});
 for(let k=0;k<4;k++){const m=new THREE.Mesh(new THREE.PlaneGeometry(7.5,1.1),new THREE.MeshStandardMaterial({map:skirtT,roughness:.8}));m.rotation.y=k*Math.PI/2;m.position.set(Math.sin(k*Math.PI/2)*3.75,-.55,Math.cos(k*Math.PI/2)*3.75);scene.add(m)}
 const fl=new THREE.Mesh(new THREE.PlaneGeometry(60,60),new THREE.MeshStandardMaterial({color:'#14171f',roughness:.7}));fl.rotation.x=-Math.PI/2;fl.position.y=-1.1;scene.add(fl);
 const POST=[],CC=['#1d4ed8','#e5e7eb','#b91c1c','#e5e7eb'],RY=[.46,.76,1.06,1.34],RC=['#b91c1c','#e8eaee','#e8eaee','#1d4ed8'],SIDE=[];
 [[-1,1],[1,1],[1,-1],[-1,-1]].forEach(([x,z],k)=>{const G=new THREE.Group(),p=new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,2.6,16),new THREE.MeshStandardMaterial({color:'#9aa3af',roughness:.3,metalness:.8}));p.position.y=.2;p.castShadow=true;G.add(p);const pad=new THREE.Mesh(new THREE.CapsuleGeometry(.085,.86,6,14),new THREE.MeshPhysicalMaterial({color:CC[k],roughness:.42,clearcoat:.4}));pad.position.set(-x*.16,.92,-z*.16);pad.castShadow=true;G.add(pad);G.position.set(x*(RP+.16),0,z*(RP+.16));scene.add(G);POST.push(G)});
 // side k looks out along n; its ropes run along t
 for(let k=0;k<4;k++){const n=V(Math.sin(k*Math.PI/2),0,Math.cos(k*Math.PI/2)),t=V(n.z,0,-n.x),ropes=RY.map((y,i)=>{const pts=[];for(let j=0;j<=24;j++)pts.push(V((j/24-.5)*2*RP,0,0));const g=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),48,.019,10),m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:RC[i],roughness:.5,transparent:true}));m.position.copy(n).multiplyScalar(RP);m.position.y=y;m.rotation.y=Math.atan2(-t.z,t.x);m.castShadow=true;scene.add(m);return {m,p0:Float32Array.from(g.attributes.position.array)}});SIDE.push({n,t,ropes,d:0,v:0,u:0,a:1,k})}
 // (each rope's own z looks out of the ring or into it: whichever way it was turned)
 for(const s of SIDE)s.sg=Math.sign(V(0,0,1).applyEuler(s.ropes[0].m.rotation).dot(s.n));
 // ---------------------------------------------------------------- the hall: dark, the crowd close, the lights on a truss over the ring
 const rows=[],tier=seatMat(40,'#1a1f2e');for(let r=0;r<10;r++)for(let k=0;k<4;k++){const n=SIDE[k].n,t=SIDE[k].t,y=-1.0+(r<3?0:(r-2)*.42),d=6.0+r*.95;if(r>2){const b=new THREE.Mesh(new THREE.BoxGeometry(2*d,.42,.95),tier);b.rotation.y=k*Math.PI/2+Math.PI;b.position.copy(n).multiplyScalar(d);b.position.y=y-.25;scene.add(b)}rows.push({n:Math.round(2*d/.62),face:k*Math.PI/2+Math.PI,at:u=>V().copy(n).multiplyScalar(d).addScaledVector(t,(u-.5)*2*d*.97).setY(y)})}
 const fans=crowd(scene,rows,{dim:.13,pal:['#1f2937','#e5e7eb','#7f1d1d','#111827','#1e3a8a','#374151']});
 const truss=new THREE.MeshStandardMaterial({color:'#2a2f3a',roughness:.4,metalness:.7}),lampM=new THREE.MeshBasicMaterial({color:'#fff6e4'});for(const k of [0,1,2,3]){const b=new THREE.Mesh(new THREE.BoxGeometry(7.4,.16,.16),truss);b.rotation.y=k*Math.PI/2;b.position.set(Math.sin(k*Math.PI/2)*3.6,6.3,Math.cos(k*Math.PI/2)*3.6);scene.add(b);for(const u of [-2.5,-.85,.85,2.5]){const l=new THREE.Mesh(new THREE.CylinderGeometry(.13,.17,.2,16),lampM);l.position.copy(b.position).add(V(Math.cos(k*Math.PI/2)*u,-.17,-Math.sin(k*Math.PI/2)*u));scene.add(l)}}
 scene.add(new THREE.HemisphereLight('#b9cbef','#6b6660',.34));
 const key=new THREE.DirectionalLight('#fff4e2',1.9);key.position.set(2.2,8,3.4);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-4.4,right:4.4,top:4.4,bottom:-4.4,near:1,far:16});key.shadow.bias=-.0005;key.shadow.normalBias=.012;scene.add(key,key.target);
 const top=new THREE.SpotLight('#fffaf0',46,14,.78,.8,1.7);top.position.set(-1.2,7,-2.4);top.target.position.set(0,0,0);scene.add(top,top.target);const rim=new THREE.DirectionalLight('#9ec2ff',1.15);rim.position.set(-4,5,-6);scene.add(rim);
 const GM=await choose(S,MENU,cfg,c=>{S.stop();start(el,done,hud,c)},done),EVT=GM.ev,NET=GM.on||null,LK=NET&&NET.link||null,GA=GM.k==='gaunt',TY=EVT?EVT.t:'pts';
 // ---------------------------------------------------------------- who is in it
 const seedFoe=()=>EVT?FOES.find(f=>f.s===EVT.s&&(EVT.lv<.5||FOES.indexOf(f)>1))||FOES[EVT.s]:FOES[Math.floor(GM.rnd()*FOES.length)];let foe=LK?{n:NET.name,c:['#b91c1c','#111827'],g:'#b3121d',s:0,tone:4}:seedFoe();
 const me_={pw:1+.03*GM.up('pw'),sp:1+.014*GM.up('sp'),chin:1+.04*GM.up('chin'),eng:1+.06*GM.up('eng'),rec:1+.04*GM.up('eng')},YOU={n:'You',c:['#1d4ed8','#f8fafc'],g:'#1e3a8a'};
 const A=[null,null,null],mkFoe=()=>player('boxing',foe.c[0],foe.c[1],'',foe.n,undefined,{tone:foe.tone,glove:foe.g,tall:1.0,weight:0});[A[0],A[1],A[2]]=await Promise.all([player('boxing',...YOU.c,'','BFS',undefined,{tone:2,glove:YOU.g,tall:1.0,weight:0}),mkFoe(),player('pitcher','#dfe5ea','#111827','','',undefined,{tall:.985,muscle:.4,weight:.1})]);
 const REF=A[2];for(const p of ['mitt','cap'])if(REF.parts[p])REF.parts[p].visible=false;for(const n in REF.bones)if(/^LeftHand(Thumb|Index|Middle|Ring|Pinky)1$/.test(n))REF.bones[n].scale.setScalar(1);if(REF.parts.pants)REF.parts.pants.material=new THREE.MeshStandardMaterial({color:'#15171c',roughness:.8});if(REF.parts.sock)REF.parts.sock.material=REF.parts.pants.material;
 for(const a of A)scene.add(a.obj);
 let D=GM.D,G,ended=false,wins=0,carry=null;const newBout=()=>{const st=R.STYLES[foe.s];G=R.bout({D,rnd:GM.rnd,style:st,rounds:EVT?EVT.r:GA?1:3,a:{...me_},b:{},auto:{D:.62,S:R.STYLES[0]},net:LK?{guest:!NET.host,tell(id,r){LK.send({e:'hit',id,k:G.F[1].act?G.F[1].act.k:'jab',r:r.k,w:r.why,E:r.E,T:r.T,c:r.ctr?1:0,b:r.bl,v:r.mph})}}:null});if(LK)G.hold=1;if(EVT&&EVT.tired)G.F[0].sta=EVT.tired;if(carry){const f=G.F[0];f.head=Math.min(1,carry.head+.12);f.body=Math.min(1,carry.body+.12);f.max=.55+.45*f.body;f.sta=Math.max(.6,carry.sta)*f.max}return G};newBout();
 // ---------------------------------------------------------------- what you see of it on the screen
 const bars=document.createElement('div');bars.className='bxh';bars.innerHTML=[0,1].map(i=>`<div class="bx${i}"><b></b><i class="hd" title="Damage"><s></s></i><i class="st" title="Breath"><u></u><s></s></i></div>`).join('');S.ui.appendChild(bars);const BQ=[0,1].map(i=>{const e=bars.children[i];return {n:e.querySelector('b'),h:e.querySelector('.hd s'),s:e.querySelector('.st s'),m:e.querySelector('.st u'),e}});
 const shield=f=>f.head*.62+f.body*.38;let lastS='';const goal=goalBar(S,GM,MENU);
 const tally=()=>{const s=G.F[0].st;return TY==='jab'?s.j:TY==='body'?s.b:TY==='slip'?s.e:TY==='ctr'?s.c:TY==='kd'?G.F[1].kd:points()};
 // the score: what you did with your hands, what you did better than him, and the result
 const points=()=>{const a=G.F[0].st,b=G.F[1].st,work=Math.min(1,a.d/(7*G.rounds)),share=a.d+b.d>0?a.d/(a.d+b.d):0,o=G.over;let s=22*work+18*share*Math.min(1,a.d/4);if(o&&o.w===0)s+=/KO/.test(o.how)?44+16*(1-((o.rn-1)*G.len+o.t)/(G.rounds*G.len)):34+(o.how.startsWith('Un')?8:3);else if(o&&o.w<0)s+=16;return clamp(Math.round(s),0,100)};
 const tick=()=>{G.F.forEach((f,i)=>{const q=BQ[i];q.h.style.width=(100*shield(f)).toFixed(1)+'%';q.s.style.width=(100*f.sta).toFixed(1)+'%';q.m.style.width=(100*f.max).toFixed(1)+'%';q.e.classList.toggle('hurt',f.dz>1.1||f.stun>.2);q.e.classList.toggle('gas',f.sta<.2)});const s=`${G.rn}|${Math.ceil(G.clock)}|${wins}|${G.phase}`;if(s===lastS)return;lastS=s;
  BQ[0].n.textContent='You';BQ[1].n.textContent=foe.n;const c=clock(Math.ceil(G.clock));hud(`Round ${G.rn}/${G.rounds} ${c}`);S.board({style:'nhl',t:[],c:[[GA?`WIN ${wins+1}`:`ROUND ${G.rn}`,'hi'],[c,G.clock<10?'hot clk':'clk']]});goal(tally());if(NET)GM.say(LK?Math.round(clamp(G.F[0].st.d*8,0,99)):points())};
 // ---------------------------------------------------------------- your hands
 let ax={x:0,y:0},bodyOn=false,blockOn=false,dirWas=0;const live=()=>G.phase==='fight'&&!ended;
 const punch=k=>()=>{if(G.phase==='count'&&G.F[0].down>0){tryUp();return}if(!live())return;blockOn=false;R.throwIt(G,G.F[0],bodyOn?(R.PUNCH[k].h==='L'?'bodyl':'bodyr'):k)};
 S.p1={down:punch('jab')};S.p2={down:punch('cross')};S.p3={down:punch('hook')};S.p4={down:punch('upper')};S.keys={KeyJ:'p1',KeyK:'p2',KeyL:'p3',KeyI:'p4',KeyU:'p4'};
 S.act={down(){if(G.phase==='count'&&G.F[0].down>0){tryUp();return}blockOn=true;dirWas=0},up(){blockOn=false}};S.act2={down(){bodyOn=true},up(){bodyOn=false}};
 S.pads([{a:'act',label:'BLOCK'},{a:'act2',label:'BODY'},{a:'p1',label:'JAB'},{a:'p2',label:'RIGHT'},{a:'p3',label:'HOOK'},{a:'p4',label:'UPPER'}]);S.ui.classList.add('bxui');S.stick(true);S.onDown=()=>{if(G.phase==='count'&&G.F[0].down>0)tryUp();else if(!S.touch)S.p1.down()};
 // block and a direction: up the screen and into him are slips, down is under it, away is a lean back
 const evade=()=>{if(!blockOn||!live()){dirWas=0;return}const l=H(ax.x,ax.y);if(l<.55){dirWas=0;return}if(dirWas)return;dirWas=1;const s=side,a=ax.x*s;let k;if(Math.abs(ax.y)>Math.abs(ax.x))k=ax.y<0?'d':s>0?'l':'r';else k=a>0?(s>0?'r':'l'):'b';R.slip(G,G.F[0],k)};
 // getting up: stop the needle in the green, as many times as it takes
 const ndl=S.sweep({speed:1.5,green:.22,label:'GET UP'});let ndT=0;const tryUp=()=>{if(!ndl.on||S.t-ndT<.16)return;ndT=S.t;const v=Math.abs(ndl.stop()),ok=v<=ndl.green;R.rise(G,G.F[0],ok);if(ok)SND.tone(660,.07,.1);else SND.tone(180,.1,.1);S.haptic(ok?20:60);if(G.F[0].down>0){ndl.speed*=1.06;ndl.start()}};
 // ---------------------------------------------------------------- the fighters' bodies
 const GUARD={twH:-.62,twC:-.12,Spine:[0,1,.20],Head:[0,1,.34],hL:[.10,1.44,.40],hR:[-.09,1.47,.25],eL:[.55,-1,.10],eR:[-.55,-1,.05],gL:1,gR:1,ground:true,LeftUpLeg:[.12,-1,.42],LeftLeg:[0,-1,-.42],RightUpLeg:[-.16,-1,.10],RightLeg:[0,-1,-.35]};
 const STAND={twH:0,twC:0,Spine:[0,1,.05],Head:[0,1,.1],hL:[.27,1.02,.16],hR:[-.27,1.02,.16],eL:[1,-.6,-.4],eR:[-1,-.6,-.4],gL:1,gR:1,ground:true,LeftUpLeg:[.10,-1,.05],LeftLeg:[0,-1,-.06],RightUpLeg:[-.10,-1,.03],RightLeg:[0,-1,-.06]};
 // where his feet belong under him: the left one ahead, the right one back and out, on the ball of it
 const FT={Left:{x:.13,z:.25,yaw:-.22,up:0},Right:{x:-.17,z:-.24,yaw:-.95,up:.42}},SQ={Left:{x:.12,z:.02,yaw:.12,up:0},Right:{x:-.12,z:-.02,yaw:-.12,up:0}};
 const _a=V(),_b=V(),_c=V(),_d=V(),_e=V(),Q1=new THREE.Quaternion(),Q2=new THREE.Quaternion(),Q3=new THREE.Quaternion(),UP=V(0,1,0);
 const init=a=>{a.stopAnim();a.b0=Object.values(a.bones).map(b=>[b,b.quaternion.clone(),b.position.clone()]);a.rate=15;a.balance=false;a.ft={Left:{p:V(),t:1,a:V(),b:V(),y:0},Right:{p:V(),t:1,a:V(),b:V(),y:0}};a.new=1;a.sw={x:0,vx:0,y:0,vy:0,z:0,vz:0};a.fold=0;setPose(a,GUARD,1,true)};init(A[0]);init(A[1]);
 const local=(p,x,z,o)=>o.set(p.x+x*Math.cos(p.f)+z*Math.sin(p.f),0,p.z-x*Math.sin(p.f)+z*Math.cos(p.f));
 const turn=(B,ax_,an)=>{B.getWorldQuaternion(Q1);Q2.setFromAxisAngle(ax_,an);Q1.premultiply(Q2);B.parent.getWorldQuaternion(Q3);B.quaternion.copy(Q3.invert().multiply(Q1));B.updateMatrixWorld(true)};
 // the feet: they stay where they were put until he has moved off them, then one steps, and never both at once. The one on the side he is going leads
 const steps=(a,p,dt)=>{const sq=a.sqr||0,v=H(p.vx,p.vz);let far=null,fd=0;for(const s of ['Left','Right']){const F=a.ft[s],q=FT[s],r=SQ[s],w=local(p,lerp(q.x,r.x,sq),lerp(q.z,r.z,sq),_a);if(a.new){F.p.copy(w);F.y=p.f+lerp(q.yaw,r.yaw,sq);F.t=1}F.w=(F.w||V()).copy(w).add(_b.set(p.vx,0,p.vz).multiplyScalar(.10));const d=F.p.distanceTo(F.w)+Math.abs(Math.atan2(Math.sin(p.f+q.yaw-F.y),Math.cos(p.f+q.yaw-F.y)))*.12,lead=((F.p.x-p.x)*p.vx+(F.p.z-p.z)*p.vz)>0?.03:0;if(F.t>=1&&d+lead>fd){fd=d+lead;far=s}}
  a.new=0;const L=a.ft.Left,Rr=a.ft.Right;if(far&&fd>(v>.2?.085:.05)&&L.t>=1&&Rr.t>=1){const F=a.ft[far];F.t=0;F.a.copy(F.p);F.ya=F.y}
  for(const s of ['Left','Right']){const F=a.ft[s],q=FT[s],r=SQ[s];if(F.t<1){F.t=Math.min(1,F.t+dt/(v>1?.13:.17));const e=ease(F.t);F.p.lerpVectors(F.a,F.w,e);const yw=p.f+lerp(q.yaw,r.yaw,sq);F.y=F.ya+Math.atan2(Math.sin(yw-F.ya),Math.cos(yw-F.ya))*e;F.p.y=Math.sin(Math.PI*F.t)*.035}else F.p.y=0;F.up=lerp(q.up,r.up,sq)}};
 const plant=a=>{const J=readNow(a);for(const s of ['Left','Right']){const F=a.ft[s],up=F.up+(F.t<1?.25*Math.sin(Math.PI*F.t):0);_a.copy(F.p);_a.y+=.086+Math.sin(up)*.125;_a.x-=Math.sin(F.y)*(1-Math.cos(up))*.10;_a.z-=Math.cos(F.y)*(1-Math.cos(up))*.10;const ky=F.y*.55+a.obj.rotation.y*.45;footTo(a,s,_a,_b.set(Math.sin(ky),.05,Math.cos(ky)),F.y,up)}};
 // the glove on the way to where the rules say it goes: the recorded punch, carried the last few centimetres onto the mark
 const spot=(o,a,act,out)=>{const p=act.p,J=o._J;if(p.bd){out.copy(J.p.Spine1).addScaledVector(J.R[1],-.015).addScaledVector(J.R[2],.10)}else{out.copy(J.hc);out.y-=p.path==='u'?.075:.035}return out};
 const glove=(i,dt)=>{const a=A[i],o=A[1-i],p=G.F[i],act=p.act;let w=0,sd='Left';if(act&&!act.fe&&!a.rag){sd=act.p.h==='L'?'Left':'Right';const t=act.t-act.at;w=t<0?ease(clamp(1+t/.13,0,1)):ease(clamp(1-t/.13,0,1))}
  {const os=sd==='Left'?'Right':'Left',mw=a.mv&&!a.rag&&!a.dn?ease(a.mv.w)*.9:0;if(mw>.02){const J=a._J,q=os==='Left'?1:-1;_c.copy(J.hc).addScaledVector(J.R[0],q*.105).addScaledVector(J.R[2],.135).addScaledVector(J.R[1],-.095);handTo(a,os,_c,[q*.45,-1,.05],mw)}}
  if(w<.01)return;const d=H(p.x-G.F[1-i].x,p.z-G.F[1-i].z);if(d>1.45)return;const T=spot(o,a,act,_c);if(act.miss){T.copy(act.miss)}else if(!act.hit){(act.mk||(act.mk=V())).copy(T)}
  // a straight punch goes through the guard's line; a round one arrives from the side
  const s=act.p.h==='L'?1:-1;_d.set(Math.sin(p.f),0,Math.cos(p.f));if(!act.miss){T.addScaledVector(_d,-.055);if(act.p.path==='r'&&!act.p.bd)T.addScaledVector(_e.set(_d.z,0,-_d.x),s*.085);if(act.p.path==='u')T.y-=.05}
  if(act.p.path!=='s'&&!act.hit){const u=1-w;T.addScaledVector(_e.set(_d.z,0,-_d.x),s*.16*u*(act.p.path==='r'?1:0));T.y-=act.p.path==='u'?.28*u:0}
  handTo(a,sd,T,act.p.path==='r'?[1,-.05,-.2]:act.p.path==='u'?[.25,-1,-.2]:[.5,-.8,0],w)};
 const pose=(a,P)=>{if(a.ps!==P){a.ps=P;setPose(a,P,1)}};
 const LOAD={hook:.21,bodyl:.24,upper:.27},CLIP={jab:'jab',cross:'cross2',hook:'hook',upper:'upper2',bodyl:'bodyl',bodyr:'bodyr'};
 const body=(i,dt)=>{const a=A[i],p=G.F[i];
  if(p.down>0){if(!a.dn){a.dn=1;const h=p.fall||{x:0,z:0,k:1};a.mv=null;a.obj.updateMatrixWorld(true);a.fallDown({vel:V(p.vx*.5+h.x*.7,0,p.vz*.5+h.z*.7),mass:79,mu:.85,brace:.15,tone:.32,pitch:V(h.x*2.6*h.k,h.up||0,h.z*2.6*h.k),spin:h.s||0});a.lay=0}
   if(a.rag){a.lay+=dt;const q=a.rag.p;p.x=clamp((q[0].x+q[1].x)/2,-R.HALF,R.HALF);p.z=clamp((q[0].z+q[1].z)/2,-R.HALF,R.HALF)}return}
  if(a.dn===1){a.dn=2;a.pose={};a.tw=0;const T=a.getUp({rate:1.55,cut:.7});a.gt=Math.min(T,2.45);a.gw=0}
  if(a.dn===2){a.gw+=dt;a.update(dt);const h=a.bones.Hips.getWorldPosition(_a);p.x=clamp(h.x,-R.HALF,R.HALF);p.z=clamp(h.z,-R.HALF,R.HALF);p.f=a.obj.rotation.y;if(a.gw>=a.gt||G.phase==='fight'){a.dn=0;a.settle(.35);a.ps=null;a.new=1}return}
  const done_=G.phase==='over',rest=G.phase==='rest'||G.phase==='intro'&&G.wait>1.1||done_||G.phase==='count'||G.phase==='ready'&&G.riser!==i;a.sqr=lerp(a.sqr||0,rest?1:0,1-Math.exp(-dt*5));
  if(done_&&G.over.w===i){pose(a,'celebrate')}else pose(a,rest?STAND:GUARD);const P=a.pose;
  // hands: high in front of his face when he blocks, lower and heavier when he is tired
  if(!rest){const b=p.blk,ti=(1-clamp(p.sta/.5,0,1))*.07*(1-b),br=Math.sin(S.t*(3.2+3*(1-p.sta))+i*2)*.008*(1+1.6*(1-p.sta)),bob=p.act||p.stun>0?0:Math.sin(S.t*7.4+i*1.7)*.010*p.sta;P.hL=[lerp(.10,.075,b),lerp(1.44,1.575,b)-ti+br+bob,lerp(.40,.285,b)];P.hR=[lerp(-.09,-.075,b),lerp(1.47,1.575,b)-ti+br+bob,lerp(.25,.275,b)];P.eL=[lerp(.55,.25,b),-1,lerp(.10,.25,b)];P.eR=[lerp(-.55,-.25,b),-1,lerp(.05,.25,b)];P.Spine=[0,1,.20+.12*b+br*2];P.twH=lerp(-.62,-.42,b)}
  // a new punch: its recording starts just far enough ahead that the fist is there when the rules say it lands
  const act=p.act;if(act&&act.id!==a.aid){a.aid=act.id;const n=CLIP[act.k],sl=act.at/act.p.at;const ld=LOAD[act.k]||act.p.at;if(!act.fe)a.move(n,{at:-ld,rate:ld/act.at,fade:.10,root:.35,end:.12,hold:true});else a.move('jab',{at:-.20,rate:1,fade:.07,root:.35,end:-.06,hold:true})}
  if(a.mv&&!a.mv.out&&(!act||act.t>act.at+act.rec*.34))a.moveOut(.20);if(p.stun>.12&&a.mv&&!a.mv.out)a.moveOut(.08);
  // step in behind it, and the momentum of what hits him: his chest goes with his head, on a spring
  let lu=0;if(act&&!act.fe){const d=H(p.x-G.F[1-i].x,p.z-G.F[1-i].z),need=clamp(d-(act.p.path==='s'?.92:.72),0,.22);lu=need*(act.t<act.at?ease(act.t/act.at):1-ease(clamp((act.t-act.at)/act.rec,0,1)))}a.lu=lerp(a.lu||0,lu,1-Math.exp(-dt*30));
  const s=a.sw,n=Math.max(1,Math.ceil(dt/.008)),h=dt/n;for(let q=0;q<n;q++)for(const k of ['x','y','z']){s['v'+k]+=(-s[k]*150-s['v'+k]*15)*h;s[k]+=s['v'+k]*h}
  const lx=p.hx+s.x,lz=p.hz*.75+s.z,wob=p.stun>.15?Math.sin(S.t*11)*.05:p.dz>1?Math.sin(S.t*4.2)*.03:0;a.lx=lx+wob;a.lz=lz;a.ly=p.hy;
  const sit=.075+.03*Math.sin(S.t*3.7+i)*p.sta*(act?0:1)+.05*p.blk+Math.max(0,-p.hy)*.92+(p.stun>.1?.05:0)+Math.abs(lx)*.16;a.sit=lerp(a.sit||0,rest?.012:sit,1-Math.exp(-dt*24));
  a.obj.position.set(p.x+Math.sin(p.f)*a.lu+Math.cos(p.f)*lx*.28,-a.sit,p.z+Math.cos(p.f)*a.lu-Math.sin(p.f)*lx*.28);a.obj.rotation.set(0,p.f,0);a.look=rest?null:_d.copy(A[1-i].obj.position).setY(1.38);
  // every frame is worked out from the bones' own rest, so nothing he did last frame is still on him
  for(const [b,q,v] of a.b0){b.quaternion.copy(q);b.position.copy(v)}a._tw=null;steps(a,p,dt);a.update(dt);
  // the slip and the snap: bent at the waist and the chest, the rest at the neck
  a.obj.updateMatrixWorld(true);const fx=Math.sin(p.f),fz=Math.cos(p.f),X=Math.asin(clamp(a.lx*.72/.60,-.8,.8)),Z=Math.asin(clamp((a.lz+Math.max(0,-p.hy)*.45)/.60,-.7,.7)),AX=_a.set(fz,0,-fx),AF=_b.set(fx,0,fz);
  for(const [b,k] of [['Spine',.55],['Spine1',.45]]){turn(a.bones[b],AF,-X*k);turn(a.bones[b],AX,Z*k)}if(Math.abs(s.y)>.003)turn(a.bones.Spine1,UP,s.y);
  const nz=clamp(p.uz*.030,-.55,.3),nx=clamp(p.ux*.030,-.5,.5);a.nz=lerp(a.nz||0,nz,1-Math.exp(-dt*34));a.nx=lerp(a.nx||0,nx,1-Math.exp(-dt*34));if(!rest){for(const [b,k] of [['Neck',.45],['Head',.55]]){turn(a.bones[b],AX,a.nz*k+clamp(a.ly*.8,-.2,.1)*0);turn(a.bones[b],AF,-a.nx*k);turn(a.bones[b],UP,a.nx*k*1.1)}}
  plant(a);selfContact(a);
  // what he is wearing by now: sweat, a swelling eye, a red nose, red ribs, scuffed gloves
  const L=a.live;if(L&&L.uBare){const wt=clamp((1-p.sta)*.5+G.rn*.16+(G.len-G.clock)/G.len*.16,0,1);L.uBare.value.y=lerp(L.uBare.value.y,wt,dt*.6);const m=a.hm||(a.hm=[0,0,0,0]);L.uHurt.value.set(...m.map(x=>clamp(x,0,1)));if(L.uWear)L.uWear.value=clamp(.2+G.rn*.2,0,1)}};
 // ---------------------------------------------------------------- the referee: round the two of them, out of the way, over the man who is down
 REF.rate=8;setPose(REF,'stand',1,true);let rx=0,rz=-1.9,rvx=0,rvz=0,rcount=0;const RK={Spine:[0,1,.12],hR:[-.20,1.36,.52],hL:[.24,1.10,.34],eR:[-1,-.6,-.1],eL:[1,-.6,-.2],gR:.2,gL:.3,RightUpLeg:[-.12,-1,.1],RightLeg:[0,-1,-.14],LeftUpLeg:[.14,-1,.12],LeftLeg:[0,-1,-.14]};
 const official=dt=>{const [p,q]=G.F,mx=(p.x+q.x)/2,mz=(p.z+q.z)/2,dn=G.F.find(f=>f.down>0)||(G.phase==='ready'?G.F[G.riser]:null);let tx,tz,lx=mx,lz=mz;
  if(dn){// beside the man who is down, on the far side of him, inside the ropes
   tx=dn.x+camF.x*1.15-camR.x*.25;tz=dn.z+camF.z*1.15-camR.z*.25;if(Math.abs(tx)>2.6||Math.abs(tz)>2.6){const c=H(dn.x,dn.z)||1;tx=dn.x-dn.x/c*1.2+camF.x*.3;tz=dn.z-dn.z/c*1.2+camF.z*.3}lx=dn.x;lz=dn.z}
  else{// on the far side from the camera, a good two metres off
   tx=mx+camF.x*1.85;tz=mz+camF.z*1.85;const m=2.65;if(Math.abs(tx)>m||Math.abs(tz)>m){const s=Math.sign(camR.x*-mx+camR.z*-mz)||1;tx=clamp(tx,-m,m)+camR.x*s*.7;tz=clamp(tz,-m,m)+camR.z*s*.7}tx=clamp(tx,-m,m);tz=clamp(tz,-m,m)}
  // never through anybody
  for(const f of G.F){const d=H(tx-f.x,tz-f.z);if(d<1.05){const k=(1.05-d)/(d||1);tx+=(tx-f.x)*k;tz+=(tz-f.z)*k}}
  let dx=tx-rx,dz=tz-rz,d=H(dx,dz);const sp=Math.min(dn?2.6:1.7,d*2.2);let wx=d>.12?dx/d*sp:0,wz=d>.12?dz/d*sp:0;for(const f of G.F){const ex=rx-f.x,ez=rz-f.z,e=H(ex,ez);if(e<1.15&&e>.01){wx+=ex/e*(1.15-e)*5;wz+=ez/e*(1.15-e)*5}}
  const k=1-Math.exp(-dt*6);rvx+=(wx-rvx)*k;rvz+=(wz-rvz)*k;rx=clamp(rx+rvx*dt,-2.75,2.75);rz=clamp(rz+rvz*dt,-2.75,2.75);const v=H(rvx,rvz);
  REF.obj.position.set(rx,0,rz);const face=Math.atan2(lx-rx,lz-rz);let e=Math.atan2(Math.sin(face-REF.obj.rotation.y),Math.cos(face-REF.obj.rotation.y));REF.obj.rotation.y+=clamp(e,-4*dt,4*dt);const f=REF.obj.rotation.y,fw=rvx*Math.sin(f)+rvz*Math.cos(f);
  if(v>.45){REF.stride(v,fw<-.1);if(!dn){REF.tw=0}else REF.tw=1;REF.pose={}}else{REF.stride(0);setPose(REF,dn&&G.phase==='count'?RK:'stand',1);if(dn&&G.phase==='count'){const u=(G.count%1),c=Math.sin(Math.min(1,u*3)*Math.PI);REF.pose.hR=[-.22,1.42-.16*c,.44+.16*c]}else if(G.phase==='over'){}}
  REF.look=_e.set(lx,dn&&dn.down>0?.3:1.4,lz).clone();REF.update(dt)};
 // ---------------------------------------------------------------- sweat in the lights
 const spray=[],sm=new THREE.MeshBasicMaterial({color:'#e9f3ff',transparent:true,opacity:.8});for(let k=0;k<90;k++){const m=new THREE.Mesh(new THREE.SphereGeometry(.0065,5,4),sm.clone());m.visible=false;scene.add(m);spray.push({m,v:V(),l:0})}
 const mist=(p,d,n,sp)=>{for(let k=0;k<n;k++){const s=spray.find(q=>q.l<=0);if(!s)return;s.l=rand(.35,.75);s.m.visible=true;s.m.position.copy(p).add(_e.set(rand(-.05,.05),rand(-.05,.05),rand(-.05,.05)));s.m.scale.setScalar(rand(.5,1.5));s.v.copy(d).multiplyScalar(rand(.3,1)*sp).add(_e.set(rand(-.8,.8),rand(-.1,1.3),rand(-.8,.8)))}};
 // ---------------------------------------------------------------- what happened
 const told={};const once=(k,t)=>{if(told[k])return;told[k]=1;S.tip(t);clearTimeout(once.t);once.t=setTimeout(()=>S.alive&&S.tip(''),4600)};
 const smack=(T,bl)=>{const v=clamp(T,.2,1.6);SND.tone(bl?150:105,.09,.22*v,'sine',bl?80:46);SND.pad?SND.pad(v,bl):SND.thud()};
 const said=e=>{const [k,i,x,y]=e;
  if(k==='bell'){SND.bell&&SND.bell(1);S.call(GA?`MAN ${wins+1}: ${foe.n.toUpperCase()}`:`ROUND ${i}`,'gold',i===G.rounds&&G.rounds>1?'Last round':LK?'':R.STYLES[foe.s].n);A[0].new=A[1].new=1}
  else if(k==='throw'){SND.whoosh&&SND.whoosh(R.PUNCH[x].v/9);const f=G.F[i];if(f.act)f.act.miss=null}
  else if(k==='hit'){const a=A[i],o=A[1-i],p=G.F[i],q=G.F[1-i],act=p.act,rr=y;if(!act&&!rr)return;const T=rr.T||0;_d.set(Math.sin(p.f),0,Math.cos(p.f));
   if(rr.k==='miss'){if(act){act.miss=(act.mk?act.mk.clone():V(p.x,1.5,p.z)).addScaledVector(_d,.16);act.miss.addScaledVector(_e.set(_d.z,0,-_d.x),(act.p.h==='L'?1:-1)*(act.p.path==='r'?-.22:.02))}if(rr.why==='slip'){if(i===1){S.pop('SLIPPED',_c.set(q.x,1.9,q.z),'good');fans.cheer(.1)}}return}
   const s=rr.p.h==='L'?1:-1,at=spot(o,a,{p:rr.p},_c).clone().addScaledVector(_d,-.10);smack(rr.E,rr.k==='block');
   // his own chest takes what is left of it: a twist, a shove, a fold over a body shot
   const w=o.sw;if(rr.p.path==='r')w.vy+=s*rr.E*(rr.bl?1.1:2.2);else w.vy+=s*rr.E*(rr.bl?.6:1.2);w.vz-=rr.E*(rr.p.bd?-1.1:rr.bl?.35:.7);w.vx-=(rr.p.path==='r'?s*.6:0)*rr.E;
   if(rr.k!=='block'){const m=o.hm||(o.hm=[0,0,0,0]);if(rr.p.bd)m[3]+=T*.09;else if(rr.p.path==='r')m[s>0?1:0]+=T*.10;else{m[2]+=T*.05;m[s>0?1:0]+=T*.045}mist(at,_d,Math.round(3+T*13),1.2+T*2.2);if(!rr.p.bd&&T>.8){S.shake(.012+T*.012);fans.cheer(.18*T)}}
   if(i===0){S.haptic(rr.k==='block'?8:Math.round(14+T*24));if(rr.ctr&&rr.k!=='block'){S.pop('COUNTER',_c.set(q.x,1.95,q.z),'good')}else if(T>1.05)S.pop(`${rr.mph} MPH`,_c.set(q.x,1.95,q.z),'good')}else if(rr.k!=='block'&&T>.7){S.haptic(Math.round(30+T*30))}
   if(!rr.p.bd&&T>.62&&G.F[1-i].dz>1.35&&G.F[1-i].down<=0&&!said.hurt){said.hurt=S.t;S.call(i?'YOU ARE HURT':'HE IS HURT',i?'bad':'good',i?'Cover up and move':'Go and get him');fans.cheer(.5);SND.cheer(.5)}if(said.hurt&&S.t-said.hurt>8)said.hurt=0}
  else if(k==='down'){const f=G.F[i],o=G.F[1-i],r=y,p=r.p,s=p.h==='L'?1:-1,fx=Math.sin(o.f),fz=Math.cos(o.f);f.fall=p.path==='r'?{x:fx*.5-fz*s*.7,z:fz*.5+fx*s*.7,k:.8,s:s*1.6}:{x:fx,z:fz,k:p.bd?-.35:1,s:s*.4};SND.cheer(1.4);fans.cheer(1.4);S.slowmo(.28,.9);S.shake(.03);S.haptic(i?160:[30,30,70]);S.call(i?'DOWN HE GOES':'YOU ARE DOWN',i?'good':'bad',`${p.n[0].toUpperCase()+p.n.slice(1)}, ${r.mph} mph`);if(i===0){setTimeout(()=>{if(S.alive&&G.F[0].down>0&&G.phase==='count'){ndl.speed=1.25+.2*f.kd+.35*D;ndl.green=.26-.025*f.kd;ndl.start();once('up',S.touch?'Tap BLOCK in the green to get up':'Space in the green to get up')}},1100)}}
  else if(k==='count'){SND.tone(300,.06,.12,'square');if(i>=1&&i<=9)S.call(String(i),G.F[0].down>0?'bad':'','')}
  else if(k==='rise'){ndl.hide();S.call(i?'HE GETS UP':'YOU ARE UP',i?'bad':'good',`At the count of ${Math.max(1,x)}`)}
  else if(k==='box'){SND.tone(520,.08,.1);S.call('BOX','','')}
  else if(k==='ropes'){const f=G.F[i],s=SIDE.reduce((q,c)=>f.x*c.n.x+f.z*c.n.z>f.x*q.n.x+f.z*q.n.z?c:q);s.v+=2.2}
  else if(k==='end'){SND.bell&&SND.bell(3);if(!G.over){const c=G.cards[0][i-1];S.call('END OF ROUND '+i,'gold',c[0]===c[1]?'Even round':c[0]>c[1]?'Your round on the first card':`${foe.n}'s round on the first card`);cut=1}}
  else if(k==='over')finish()};
 // online the result is the same number on both devices: 100 and up for the winner
 const netScore=()=>{const o=G.over,a=G.F[0].st.d,b=G.F[1].st.d;if(!o||o.w===-2)return clamp(Math.round(50+45*(a-b)/Math.max(1,a+b)),0,99);return o.w===0?100+Math.min(60,points()*.6|0):o.w<0?100:Math.min(99,points())};
 const finish=()=>{if(ended&&!GA)return;ndl.hide();const o=G.over,w=o.w===0,ko=/KO/.test(o.how);SND.bell&&SND.bell(3);if(w){SND.cheer(1.6);fans.cheer(1.5)}
  if(GA){if(w){wins++;carry=G.F[0];S.call(o.how.toUpperCase(),'gold',`${wins} beaten`);setTimeout(next,3200);return}}
  ended=true;S.stick(false);S.ui.classList.add('bxend');S.call(o.w===-2?'THE LINE WENT DEAD':o.w<0?'A DRAW':w&&o.why&&!ko?'THEY LEFT':w?(ko?o.how==='KO'?'KNOCKOUT':'STOPPED':'YOU WIN'):ko?(o.how==='KO'?'COUNTED OUT':'STOPPED'):`${foe.n.toUpperCase()} WINS`,w?'gold':'bad',ko?`Round ${o.rn}, ${clock(o.t)}`:o.cards?`${o.how} ${o.cards.map(c=>c.join('-')).join(', ')}`:o.why);
  const a=G.F[0].st,b=G.F[1].st,line=GA?`${wins} beaten in a row. ${foe.n} stopped the run.`:`${o.w===-2?'Cut short against':o.w<0?'Drew with':w?'Beat':'Lost to'} ${foe.n}${o.w===-2?', scored on what landed':ko?` by ${o.how} in round ${o.rn}`:o.cards?`, ${o.how.toLowerCase()} (${o.cards.map(c=>c.join('-')).join(', ')})`:', who left the ring'}. You landed ${a.l} of ${a.t}, he landed ${b.l} of ${b.t}. Hardest punch: ${a.s} mph.`;
  setTimeout(()=>{if(S.alive)GM.finish(LK?netScore():GA?wins:tally(),line)},ko?4200:3400)};
 // ---------------------------------------------------------------- the line to the other player: what happens to our man goes out, what happens to theirs comes in
 let sent=0,hi=0,met=false,seen=0;if(LK){LK.on=m=>{if(m&&m.e==='hi'){if(!met){met=true;seen=S.t;G.hold=0;G.wait=Math.max(.05,2.6-LK.rtt/2)}return}if(m&&m.e==='bye'){cutOff(1);return}if(Array.isArray(m))seen=S.t;R.hear(G,m,Math.min(.12,LK.rtt/2))};const st0=S.stop;S.stop=()=>{LK.send({e:'bye'});setTimeout(()=>LK.close(),400);st0.call(S)}}
 // they left (or their screen has been off for ten seconds): the fight is yours. The line itself broke: it is scored on what landed
 const cutOff=left=>{if(G.over||ended)return;G.phase='over';G.over={w:left?0:-2,how:left?'Walkover':'No result',why:left?`${foe.n} left the ring`:'The connection to them was lost',rn:G.rn,t:Math.round(G.len-G.clock)};finish()};
 const wire=(ev,t)=>{if(!LK||ended)return;for(const e of ev){const [k,i,x,y]=e,f=G.F[0];if(k==='throw'&&i===0&&f.act)LK.send({e:'throw',k:x,id:f.act.id,at:f.act.at,rec:f.act.rec,s:f.act.slip});else if(k==='slip'&&i===0)LK.send({e:'slip',k:x});else if(k==='down'&&i===0)LK.send({e:'down',k:Object.keys(R.PUNCH).find(q=>R.PUNCH[q].n===x)||'cross',v:y.mph});else if(k==='rise'&&i===0)LK.send({e:'rise'});else if(k==='out'&&i===0)LK.send({e:'out'});else if(k==='end'&&NET.host)LK.send({e:'end',n:i,c:G.cards})}
  if(!met&&t-hi>.3||met&&hi<1e8&&t-hi>.3){hi=t;LK.send({e:'hi'});if(met)hi=1e9}if(t-sent>.032){sent=t;const m=R.tell(G.F[0]);if(NET.host)m.push(Math.round(G.clock*100)/100);LK.fast(m)}if(LK.closed||LK.quiet()>(met?8:45))cutOff();else if(met&&t-seen>10&&!G.over)cutOff(1)};
 const next=async()=>{if(!S.alive)return;D=clamp(D+.11,0,1.1);let i=FOES.indexOf(foe);foe=FOES[(i+1)%FOES.length];const old=A[1];const n=await mkFoe();if(!S.alive)return;scene.remove(old.obj);scene.add(n.obj);A[1]=n;init(n);newBout();cut=1;A[0].dn=0;if(A[0].rag)A[0].rag=null;A[0].new=1;lastS=''};
 // ---------------------------------------------------------------- the camera: from the side, close, turning with them as they circle; you are always on the left
 const cp=V(0,1.5,4),ct=V(0,1.2,0),camR=V(1,0,0),camF=V(0,0,-1);let cut=1,side=1,yaw=0,mq=.5;
 const cam=dt=>{const [p,q]=G.F,dn=G.F.find(f=>f.down>0)||(G.phase==='ready'?G.F[G.riser]:null),fk=dn?.80:.5,u0=dn&&dn.i===0?fk:dn?1-fk:.5,ph=camera.aspect<.9;mq=lerp(mq,u0,cut?1:1-Math.exp(-dt*2.2));const mx=lerp(q.x,p.x,mq),mz=lerp(q.z,p.z,mq),d=dn?1.35:H(p.x-q.x,p.z-q.z);
  // the way across the screen is from you to him, turned a little so that we look over your near shoulder; it lags, so circling is seen
  const want=Math.atan2(-(q.z-p.z),q.x-p.x)-.20;if(cut)yaw=want;else yaw+=Math.atan2(Math.sin(want-yaw),Math.cos(want-yaw))*(1-Math.exp(-dt*(dn?.5:1.9)));
  camR.set(Math.cos(yaw),0,-Math.sin(yaw));camF.set(-Math.sin(yaw),0,-Math.cos(yaw));const w=Math.max(d,.9)+(ph?.72:1.15),D_=clamp(w/2/Math.tan(camera.fov*Math.PI/360)/Math.max(.45,Math.min(camera.aspect,1.15)),3.1,ph?5.6:4.7)+(dn?.7:0);
  _a.set(mx,0,mz).addScaledVector(camF,-D_);_a.y=dn?1.85:ph?1.55:1.42;_b.set(mx,dn?.75:ph?1.02:1.16,mz);if(cut){cp.copy(_a);ct.copy(_b);cut=0;S.cut()}else{cp.lerp(_a,1-Math.exp(-dt*5));ct.lerp(_b,1-Math.exp(-dt*6))}camera.position.copy(cp);camera.lookAt(ct);
  side=1;for(const G of POST){_c.subVectors(G.position,cp);G.visible=_c.x*(ct.x-cp.x)+_c.z*(ct.z-cp.z)<=0||(_c.x*(ct.x-cp.x)+_c.z*(ct.z-cp.z))/H(ct.x-cp.x,ct.z-cp.z)>H(ct.x-cp.x,ct.z-cp.z)-.9}
  // the ropes between us and them fade out
  for(const s of SIDE){const o=(cp.x*s.n.x+cp.z*s.n.z)>RP-.35?0:1;s.a=lerp(s.a,o,1-Math.exp(-dt*7));s.ropes.forEach(r=>{r.m.visible=s.a>.10;r.m.material.opacity=s.a;r.m.castShadow=s.a>.5;r.m.material.depthWrite=s.a>.6})}};
 S.focus=()=>cp.distanceTo(ct);
 const ropeStep=dt=>{for(const s of SIDE){let push=0,u=s.u;for(const f of G.F){const k=f.x*s.n.x+f.z*s.n.z;if(k>R.HALF-.12){push=Math.max(push,k-R.HALF+.20);u=f.x*s.t.x+f.z*s.t.z}}s.u=lerp(s.u,u,1-Math.exp(-dt*14));s.v+=((push-s.d)*260-s.v*11)*dt;s.d+=s.v*dt;if(Math.abs(s.d)<.001&&!s.on)continue;s.on=Math.abs(s.d)>.001;s.ropes.forEach((r,i)=>{const P=r.m.geometry.attributes.position,k=[.7,1,1,.75][i];for(let j=0;j<P.count;j++){const x=r.p0[j*3],e=Math.max(0,1-Math.abs(x-s.u*Math.sign(V(1,0,0).applyEuler(r.m.rotation).dot(s.t)))/(RP+.1));P.setZ(j,r.p0[j*3+2]+s.sg*s.d*k*e*e*(3-2*e)*(1-Math.abs(x/RP)**4))}P.needsUpdate=true})}};
 S.onFrame=(dt,t)=>{ax=S.axis();const auto=window.__bfs3dAuto,f=G.F[0];if(!auto)R.guard(f,blockOn);evade();const mvx=blockOn?.35:1,inp=auto?null:{x:(camR.x*ax.x+camF.x*ax.y)*mvx,z:(camR.z*ax.x+camF.z*ax.y)*mvx};
  for(let l=dt;l>1e-5;l-=1/60)R.step(G,Math.min(l,1/60),inp);const ev=G.ev.splice(0);wire(ev,t);for(const e of ev)said(e);
  if(live()){const d=H(G.F[0].x-G.F[1].x,G.F[0].z-G.F[1].z);if(d>1.35)once('m',S.touch?'Thumb moves you. Step in until your jab reaches':'Arrows move you. Step in until your jab reaches, then J');else if(G.F[1].st.l>1)once('b',S.touch?'Hold BLOCK, and push a way to slip':'Hold Space to block. Space and an arrow slips the punch');else if(f.sta<.3)once('s','Out of breath. Step back and let it come back');else if(G.F[0].st.l>4)once('d',S.touch?'Hold BODY and punch to go downstairs':'Hold Shift and punch to go downstairs')}
  body(0,dt);body(1,dt);official(dt);ropeStep(dt);tick();cam(dt);fans.update(t,dt);
  spray.forEach(s=>{if(s.l>0){s.l-=dt;s.v.y-=9.8*dt;s.v.multiplyScalar(1-1.4*dt);s.m.position.addScaledVector(s.v,dt);s.m.material.opacity=Math.min(.8,s.l*2);if(s.l<=0||s.m.position.y<.005){s.l=0;s.m.visible=false}}})};
 // the gloves go home after everybody is posed; then nobody goes through anybody
 const apart=S.apart;S.apart=dt=>{for(const a of [A[0],A[1]])if(!a.rag)readNow(a);glove(0,dt);glove(1,dt);for(const a of [A[0],A[1]])if(!a.rag&&(a.mv||a.dn))selfContact(a);A[0].hold=G.F[0].act&&!G.F[0].act.hit?(G.F[0].act.p.h):null;A[1].hold=G.F[1].act&&!G.F[1].act.hit?(G.F[1].act.p.h):null;apart(dt)};
 S.state=()=>({phase:ended?'done':G.phase,G});S.men=A;
 S.call(GA?'THE GAUNTLET':EVT?EVT.n.toUpperCase():`YOU AND ${foe.n.toUpperCase()}`,'gold',GA?'One round each':`${G.rounds} round${G.rounds>1?'s':''}${LK?'':', '+R.STYLES[foe.s].n.toLowerCase()}`);
 return {stop:()=>S.stop()}}
