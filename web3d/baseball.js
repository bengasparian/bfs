// BFS Baseball: a real nine-inning game. You hit (time the pitch, put the barrel on it, lay off balls), you pitch (pick it, aim it,
// hit the green) and the fielders and runners play it out by the rules in ballgame.js. web/bfs_ball.js is the club around it.
// Online (cfg.on.ball) two people share one game: the pitcher's device sends each pitch, the hitter's device answers with what the bat did, and
// both work out the play from those numbers by the same rules, so they always agree.
// start(el, done, hud, cfg): cfg = {away, home, user: 0|1, inn, level, play:'both'|'bat'|'pitch', g: a saved game, save(g)}
import {putFace} from './faces.js';
import {THREE,stage,hour,lvD,player,kit,setPose,slideFeet,slideOver,SND,clamp,lerp,rand,LEVELS} from './core.js';
import * as ME from './me.js';
import {pci as pciMark} from './hud.js';
import * as B from './ballgame.js';
import {guards} from './catcher.js';
import {pitcherStyle,hitterStyle,beatAt,park,ballAndZone,hitter,onMound,moundH,REL,SET,LOAD,SWING} from './ballpark.js';
const {ZONE,BR,BASE,PITCH,G,MOUND}=B;const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const P2={ready:{Spine:[0,1,.42],Head:[0,1,.12],hR:[-.26,.62,.42],hL:[.24,.60,.44],eR:[-1,-.4,-.2],eL:[1,-.4,-.2],RightUpLeg:[-.28,-1,.58],RightLeg:[-.04,-1,-.44],LeftUpLeg:[.28,-1,.58],LeftLeg:[.04,-1,-.44],gR:.3},
 squat:{Spine:[0,1,.85],Head:[0,1,.1],hL:[.05,.74,.62],hR:[-.30,.46,-.02],eL:[1,-.6,0],eR:[-1,-.2,-.4],upL:[0,.4,-1],RightUpLeg:[-.62,-.10,.78],RightLeg:[.10,-1,-.34],LeftUpLeg:[.62,-.10,.78],LeftLeg:[-.10,-1,-.34],gR:.8},
 ump:{Spine:[0,1,.95],Head:[0,1,.1],hR:[-.28,.62,.40],hL:[.28,.62,.40],eR:[-1,-.2,0],eL:[1,-.2,0],RightUpLeg:[-.34,-1,.62],RightLeg:[-.04,-1,-.5],LeftUpLeg:[.34,-1,.62],LeftLeg:[.04,-1,-.5]},
 scoop:{Spine:[0,.62,.8],Head:[0,.7,.6],hL:[.10,.16,.72],hR:[-.10,.34,.62],eL:[1,-.1,0],eR:[-1,0,0],upL:[0,.3,-1],RightUpLeg:[-.40,-.55,.80],RightLeg:[-.02,-.95,-.55],LeftUpLeg:[.40,-.55,.80],LeftLeg:[.02,-.95,-.55]},
 reach:{Spine:[0,1,.02],Head:[0,1,-.25],hL:[.10,1.98,.36],hR:[-.14,1.74,.40],eL:[1,-.2,.1],eR:[-1,-.5,.3],upL:[0,.2,-1],RightUpLeg:[-.12,-1,.16],RightLeg:[0,-1,-.22],LeftUpLeg:[.12,-1,.06],LeftLeg:[0,-1,-.2]},
 chest:{Spine:[0,1,.12],hL:[.08,1.30,.52],hR:[-.14,1.22,.42],eL:[1,-.6,0],eR:[-1,-.6,0],upL:[0,.3,-1],RightUpLeg:[-.14,-1,.2],RightLeg:[0,-1,-.2],LeftUpLeg:[.14,-1,.2],LeftLeg:[0,-1,-.2]},
 stretch:{Spine:[0,1,.5],hL:[.10,1.18,.98],hR:[-.4,.9,.1],eL:[.6,-1,0],eR:[-1,-.4,-.2],upL:[.8,-.6,0],LeftUpLeg:[.10,-.62,.80],LeftLeg:[0,-.9,.35],RightUpLeg:[-.10,-.78,-.62],RightLeg:[0,-.62,-.78]},
 lead:{Spine:[0,1,.42],Head:[0,1,.1],hR:[-.3,.72,.34],hL:[.3,.72,.34],eR:[-1,-.4,-.2],eL:[1,-.4,-.2],RightUpLeg:[-.36,-1,.5],RightLeg:[-.04,-1,-.4],LeftUpLeg:[.36,-1,.5],LeftLeg:[.04,-1,-.4]},
 slide:{ground:false,Spine:[0,.62,-.78],Head:[0,.95,.1],RightArm:[-.7,.2,-.6],RightForeArm:[-.5,.6,-.3],LeftArm:[.7,.1,-.7],LeftForeArm:[.4,.7,-.2],LeftUpLeg:[.10,-.10,1],LeftLeg:[0,-.04,1],RightUpLeg:[-.34,-.12,.85],RightLeg:[.7,-.12,.30],drop:.80}};
const NAMES={'1B':'SINGLE','2B':'DOUBLE','3B':'TRIPLE',GO:'GROUND OUT',FLY:'FLY OUT',LINE:'LINED OUT',POP:'POPPED UP',DP:'DOUBLE PLAY',FC:"FIELDER'S CHOICE",FOULOUT:'FOUL OUT'};
const ORD=n=>n+(['th','st','nd','rd'][(n%100-20)%10]||['th','st','nd','rd'][n%100]||'th');
const E=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export function demoTeam(n,ab,c1,c2,a=50,rand=(a,b)=>a+Math.random()*(b-a)){const L=['Marsh','Okafor','Delgado','Whitlock','Tanaka','Brandt','Quintero','Ferris','Boone','Hale','Sorensen','Pruitt'],pos=['CF','SS','1B','LF','3B','RF','DH','2B','C'],r=(m=0)=>Math.round(clamp(a+m+rand(-12,12),20,99));
 return {n,ab,c1,c2,hit:pos.map((p,i)=>({n:L[i],pos:p,no:2+i*5,con:r(i<5?5:-4),pow:r(i>1&&i<6?7:-5),spd:r(),glv:r(),hot:[rand(-.7,.7),rand(-.6,.6)]})),pit:[0,1,2].map(k=>({n:L[9+k],no:31+k*9,vel:r(5),ctl:r(),mov:r(),sta:k?25:60,mix:['FB',['SL','CB','CH'][k],['CH','SI','CT'][k],['CB','SL','CB'][k]]}))}}
// online: two sides with the same ratings, man for man, drawn from the match's own number. The host's club bats second
function netTeams(cfg,on,net){const seed=()=>{let s=on.seed|0;return ()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}},ab=n=>String(n).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,3)||'BFS';
 const mk=(n,c)=>{const r=seed();return demoTeam(n,ab(n),c,'#f8fafc',55,(a,b)=>a+r()*(b-a))},names=net.host?[net.name,net.me]:[net.me,net.name];cfg.away=mk(names[0],'#b91c1c');cfg.home=mk(names[1],'#1d4ed8');if(cfg.away.ab===cfg.home.ab)cfg.home.ab=cfg.home.ab.slice(0,2)+'2';
 cfg.user=net.host?1:0;cfg.inn=2;cfg.play='both';cfg.level=3;cfg.first=false}
export async function start(el,done,hud,cfg){
 const demo=!cfg||cfg.demo;cfg=cfg||{};const ON=cfg.on||null,NET=ON&&ON.ball||null;if(NET)netTeams(cfg,ON,NET);const T=[cfg.away||demoTeam('Harbor City Gulls','HCG','#0e7490','#f8fafc'),cfg.home||demoTeam('Riverside Foxes','RIV','#c2410c','#f8fafc')],U=cfg.user??1,play_=cfg.play||'both';
 const DAY=hour(),S=await stage(el,{game:'baseball',net:!!(cfg&&cfg.on),lens:{grade:[1.03,1,.97]},bg:'#02040c',bloom:.38,exposure:1.04,fov:38,hfov:30,envI:.6,env:'night',ground:'#4a3a28',...DAY.st});const {scene,camera}=S;scene.fog=new THREE.Fog('#02040c',90,260);S.maxFov=70;
 const g=cfg.g||B.newGame(cfg.inn||(demo?3:9));let LV=cfg.level||1,D=0;
 // ---- the board, the players
 const drawBoard=(c,w,h)=>{c.textAlign='left';c.textBaseline='middle';const n=Math.max(g.len,g.inn),lo=Math.max(0,n-9),cols=Math.min(9,n);c.font='900 44px "Barlow Condensed",Impact,sans-serif';c.fillStyle='#94a3b8';for(let i=0;i<cols;i++)c.fillText(String(lo+i+1),250+i*56,70);c.fillStyle='#facc15';c.fillText('R',800,70);c.fillText('H',890,70);
  [0,1].forEach(t=>{const y=170+t*110;c.fillStyle=T[t].c1;c.fillRect(24,y-42,12,84);c.fillStyle='#f8fafc';c.font='900 80px "Barlow Condensed",Impact,sans-serif';c.fillText(T[t].ab,54,y+4);c.font='800 58px "Barlow Condensed",Impact,sans-serif';for(let i=0;i<cols;i++){const v=g.line[t][lo+i];if(v!=null)c.fillText(String(v),250+i*56,y+4)}c.fillStyle='#facc15';c.fillText(String(g.score[t]),800,y+4);c.fillText(String(g.hits[t]),890,y+4)});
  c.textAlign='center';const gr=c.createLinearGradient(300,0,720,0);gr.addColorStop(0,'#ff4fd8');gr.addColorStop(1,'#22d3ee');c.fillStyle=gr;c.font='italic 900 92px "Barlow Condensed",Impact,sans-serif';c.fillText('BFS BASEBALL',w/2,430)};
 const PK=park(S,{hour:DAY,board:drawBoard}),{fans}=PK;const BZ=ballAndZone(scene),{ball,zoneL}=BZ;
 const K=[0,1].map(()=>({}));      // uniforms: [team][slot] -> the materials, made once and swapped when the teams change ends
 const lit=m=>{for(const k in m){const x=m[k];x.userData.envMul=4;if('envMapIntensity' in x)x.envMapIntensity=1;x.userData.envSet=1}return m};
 // p: whose uniform it is. You look the way you made yourself; everybody else has the same face and skin every game
 const seedOf=s=>{let h=7;for(const c of String(s))h=(h*31+c.charCodeAt(0))>>>0;return h%9973+1},bodyFor=(p,t)=>!p||!p.n?{}:p.me?ME.look('baseball',ME.read('baseball'),T[t].c1,T[t].c2):{tone:seedOf(p.n)%7,seed:seedOf(p.n+(p.no||'')),tall:1+(seedOf(p.n+'h')%60-22)/1000};
 const suit=(t,slot,type,no,name='',p)=>{if(!K[t][slot]){const b=bodyFor(p,t),k=kit(type,T[t].c1,T[t].c2,no,name,b),m=lit(k.mats);if(p)Object.defineProperty(m,'who_',{value:{is:k.man.is,tall:b.tall}});K[t][slot]=m}return K[t][slot]};
 const dress=(a,m)=>{for(const n in a.parts){const p=a.parts[n],x=m[n];if(x){p.material=x;p.visible=true}else p.visible=false}if(m.who_)putFace(a.parts,...m.who_.is);if(m.who_&&m.who_.tall)a.obj.scale.setScalar(m.who_.tall)};
 const FP=['P','C','1B','2B','3B','SS','LF','CF','RF'];const who=(t,pos)=>pos==='P'?T[t].pit[g.arm[t]]:T[t].hit.find(h=>h.pos===pos)||{};
 const mk=async(type,build,t,no,name)=>{const a=await player(type,T[t].c1,T[t].c2,no,name,build);scene.add(a.obj);return a};
 const f0=1-g.half;const [pitcher,batter,...rest]=await Promise.all([mk('pitcher','baseball',f0,who(f0,'P').no,who(f0,'P').n),mk('baseball','baseball',g.half,7,''),...FP.slice(1).map(p=>mk('pitcher','baseball_far',f0,who(f0,p).no,'')),...[1,2,3].map(k=>mk('baseball','baseball_far',g.half,20+k,'')),mk('pitcher','baseball_far',0,'')]);
 const FL={P:{a:pitcher}};FP.slice(1).forEach((p,i)=>FL[p]={a:rest[i]});const RN=[null,rest[8],rest[9],rest[10]],ump=rest[11];
 // the man in the crouch and the man behind him look out through a cage
 {const MASK=new THREE.MeshStandardMaterial({color:'#14171c',metalness:.7,roughness:.35}),arc=(q,r,w,rot,y,z,x=0)=>{const m=new THREE.Mesh(new THREE.TorusGeometry(r,.0042,6,18,w),MASK);m.rotation.set(...rot);m.position.set(x,y,z);q.add(m)};
  for(const a of [rest[FP.slice(1).indexOf('C')],ump]){const q=new THREE.Group();for(const [r,y] of [[.082,-.075],[.094,-.040],[.098,.004],[.094,.052]])arc(q,r,Math.PI*.9,[Math.PI/2,0,Math.PI*.05],y,.012);for(const x of [-.034,.034])arc(q,.105,Math.PI*.62,[0,-Math.PI/2,-Math.PI*.31],-.010,0,x);
   const H=a.bones.Head,s=H.getWorldScale(new THREE.Vector3()).x||1;q.scale.setScalar(1/s);q.position.set(0,.085/s,.035/s);q.name='cage';H.add(q)}}
 dress(ump,lit(kit('pitcher','#15181d','#15181d','').mats));ump.parts.mitt&&(ump.parts.mitt.visible=false);if(ump.parts.pants)ump.parts.pants.material=lit({p:kit('hockey','#23272e','#23272e').mats.shirt}).p;
 for(const p in FL){const f=FL[p];f.pos=p;f.x=f.z=0;f.a.rate=10}
 const HT=hitter(S,batter);HT.stance(0);let P0=onMound(pitcher);
 const uniforms=()=>{const f=1-g.half,b=g.half;for(const p in FL){const w=who(f,p),k='f'+p+(p==='P'?g.arm[f]:'');dress(FL[p].a,suit(f,k,'pitcher',w.no??'',p==='P'?w.n:'',w));if(p==='C'){const h=suit(b=== -1?0:f,'cm','baseball','');FL[p].a.parts.helmet.material=h.helmet;FL[p].a.parts.helmet.visible=true;FL[p].a.parts.cap.visible=false;guards(FL[p].a,'#1b2230');FL[p].a.guardColor(new THREE.Color(T[f].c1).multiplyScalar(.30).getHex())}}
  [1,2,3].forEach(k=>{const i=g.on[k-1]??(g.up[b]+9-k)%9,h=T[b].hit[i];dress(RN[k],suit(b,'b'+i,'baseball',h.no,h.n,h))})};
 const batUp=()=>{const b=g.half,i=g.up[b],h=T[b].hit[i];dress(batter,suit(b,'b'+i,'baseball',h.no,h.n,h))};
 // a dive on the infield is low and flat: the recording is a high one, so he is kept near the ground and his legs trail straight behind him
 const DV=[[-.5,-.62],[-.36,-.64],[-.27,-.55],[-.18,-.40],[-.09,-.24],[0,-.09],[.08,0]],hump=(t,a,b,c,d)=>t<=a||t>=d?0:t<b?(t-a)/(b-a):t>c?(d-t)/(d-c):1,LOW=[['LeftUpLeg',[-1,0,0],t=>.34*hump(t,-.16,-.02,.10,.26)],['RightUpLeg',[-1,0,0],t=>.34*hump(t,-.16,-.02,.10,.26)],['LeftLeg',[1,0,0],t=>-.62*hump(t,-.30,-.12,.10,.24)],['RightLeg',[1,0,0],t=>-.52*hump(t,-.30,-.12,.10,.24)]];
 const dive=(a,l,o={})=>{a.styles={...(a.styles||{}),divef:LOW};a.lowT=0;a.move('divef',{at:-l,rate:1,root:0,hold:true,fade:.2,...o})};
 const lowDive=(a,dt)=>{if(!a.mv||a.mv.name!=='divef'){if(a.lowT!=null){a.lowT=null;a.obj.position.y=moundH(a.obj.position.x,a.obj.position.z)}return}a.lowT+=dt;const t=a.mv.t-a.mv.m.key/a.mv.m.fps;let k=1;while(k<DV.length-1&&DV[k][0]<t)k++;const A=DV[k-1],Z=DV[k];a.obj.position.y=lerp(A[1],Z[1],clamp((t-A[0])/(Z[0]-A[0]),0,1))*Math.min(1,a.lowT/.12)};
 // ---- where everybody stands between pitches
 // he turns the way a man turns, not all at once
 const turnTo=(a,x,z)=>{const p=a.obj.position;a.yt=Math.atan2(x-p.x,z-p.z)},turning=(a,dt,w=9)=>{if(a.yt==null)return;const e=Math.atan2(Math.sin(a.yt-a.obj.rotation.y),Math.cos(a.yt-a.obj.rotation.y));if(Math.abs(e)<.01){a.obj.rotation.y=a.yt;a.yt=null;return}a.obj.rotation.y+=clamp(e,-w*dt,w*dt)};
 // the pocket of his mitt (the ball sits there), and the mitt put where the ball will be
 const pocket=(a,v=V(0,0,0))=>{const s=a===pitcher&&a.st&&a.st.left?'Right':'Left',B=a.bones,h=B[s+'Hand'].getWorldPosition(V(0,0,0)),m=B[s+'HandMiddle1'].getWorldPosition(v),d=m.clone().sub(h),i=B[s+'HandIndex1'].getWorldPosition(V(0,0,0)).sub(h),k=B[s+'HandPinky1'].getWorldPosition(V(0,0,0)).sub(h),n=(s==='Left'?k.cross(i):i.cross(k)).normalize();return m.addScaledVector(d.normalize(),.055).addScaledVector(n,.055)};
 const inHand=(a,L,v=V(0,0,0))=>{const s=L?'Left':'Right',B=a.bones,h=B[s+'Hand'].getWorldPosition(_h0),m=B[s+'HandMiddle1'].getWorldPosition(v),i=B[s+'HandIndex1'].getWorldPosition(_h1).sub(h),k=B[s+'HandPinky1'].getWorldPosition(_h2).sub(h),n=(L?k.cross(i):i.cross(k)).normalize();return m.addScaledVector(_h3.copy(m).sub(h).normalize(),.030).addScaledVector(n,.040)},_h0=V(0,0,0),_h1=V(0,0,0),_h2=V(0,0,0),_h3=V(0,0,0);
  const mittAt=(a,q,base,w=1,yaw)=>{const p=a.obj.position,y=yaw??a.yt??a.obj.rotation.y,s=Math.sin(y),c=Math.cos(y),k=a.obj.scale.y,dx=q.x-p.x,dz=q.z-p.z,hi=q.y-p.y>1.25,h=[clamp((dx*c-dz*s)/k,-.50,.80),clamp((q.y-p.y)/k-(hi?.10:-.04),.12,2.05),clamp((dx*s+dz*c)/k-.05,.10,.74)],b=base.hL;setPose(a,{...base,hL:b.map((v,i)=>lerp(v,h[i],w))},1)};
 const face=(a,x,z)=>{const p=a.obj.position;a.obj.rotation.set(0,Math.atan2(x-p.x,z-p.z),0)};
 const setField=()=>{const sp=B.spots({dp:g.on[0]!=null&&g.outs<2,in3:cfg.in3});for(const p in FL){if(p==='P')continue;const f=FL[p],a=f.a;[f.x,f.z]=sp[p];f.hx=f.x;f.hz=f.z;a.mv=null;a._from=null;a.yt=null;a.obj.position.set(f.x,0,f.z);face(a,0,p==='C'?MOUND:0);a.play('idle',0);setPose(a,p==='C'?P2.squat:P2.ready,1,true);f.st='set'}
  FL.P.x=FL.P.hx=0;FL.P.z=FL.P.hz=-17.2;FL.P.st='set';ump.obj.position.set(.25,0,2.75);ump.obj.rotation.set(0,Math.PI,0);ump.play('idle',0);setPose(ump,P2.ump,1,true);
  [1,2,3].forEach(k=>{const a=RN[k],on=g.on[k-1]!=null;a.obj.visible=on;a.mv=null;a.obj.rotation.x=0;if(on){const u=k===3?.12:.125,A=BASE[k],N=BASE[(k+1)%4];a.obj.position.set(lerp(A[0],N[0],u),0,lerp(A[1],N[1],u));face(a,0,MOUND);a.play('idle',0);setPose(a,P2.lead,1,true)}});batter.obj.rotation.x=0};
 // ---- the scoreboard on screen
 const bug=document.createElement('div');bug.className='bbug';S.ui.querySelector('.a3bug').style.display='none';S.ui.appendChild(bug);
 const paintBug=()=>{const b=g.half,f=1-b,h=T[b].hit[g.up[b]],bx=g.box[b][g.up[b]]||{},P=who(f,'P'),tr=B.tired(P,g.pc[f]);
  bug.innerHTML=`<div class="bbt">${[0,1].map(t=>`<span style="--c:${T[t].c1}"><i>${E(T[t].ab)}</i><b>${g.score[t]}</b></span>`).join('')}</div><div class="bbi"><b>${b?'▼':'▲'} ${g.inn}</b><svg viewBox="0 0 34 22" aria-hidden="true">${[[25,11,0],[17,3.5,1],[9,11,2]].map(([x,y,k])=>`<rect x="${x-4}" y="${y-4}" width="8" height="8" transform="rotate(45 ${x} ${y})" class="${g.on[k]!=null?'on':''}"/>`).join('')}</svg></div><div class="bbc"><b>${g.b}-${g.s}</b><span>${[0,1,2].map(k=>`<i class="${k<g.outs?'on':''}"></i>`).join('')}</span></div>
  <div class="bbp"><span>${E(h.n)} <em>${bx.ab?`${bx.h}-${bx.ab}`:'0-0'}${bx.hr?`, ${bx.hr>1?bx.hr+' ':''}HR`:''}</em></span><span>P: ${E(P.n)} <em>${g.pc[f]}${tr>.35?tr>.7?' · tired':' · tiring':''}</em></span></div>`;
  hud(`${T[0].ab} ${g.score[0]}, ${T[1].ab} ${g.score[1]} · ${b?'Bottom':'Top'} ${ORD(g.inn)}`);PK.paint(drawBoard);if(ON)ON.live(g.score[U])};
 // ---- the state of a pitch
 let phase='intro',pt=null,sw=null,mem={},hitF=null,res=null,ptm=0,waitT=0,typ=null,aimT=null,fast=1,skipping=false,mode='',steal=0,after=null,dare=1,camK=0;
 const batting=()=>g.half===U,mineNow=()=>batting()?play_!=='pitch':play_!=='bat';
 let np=0,netO=null,netS=0;const lvlAdj=()=>batting()?0:lerp(-20,9,D),speed=()=>batting()?lerp(.60,1,D):.9;
 // ---- your controls: the bat marker / the pitch target, the pitch buttons
 const ring=pciMark();ring.position.set(0,.78,.01);ring.visible=false;scene.add(ring);
 const spot=new THREE.Mesh(new THREE.RingGeometry(.03,.045,24),new THREE.MeshBasicMaterial({color:'#38bdf8',transparent:true,opacity:.95,depthTest:false,side:THREE.DoubleSide}));spot.renderOrder=9;spot.visible=false;scene.add(spot);
 // the timing ring closes on the marker as the ball comes in: click when they meet (the lower levels only)
 const cue=new THREE.Mesh(new THREE.RingGeometry(.092,.101,40),new THREE.MeshBasicMaterial({color:'#f8fafc',transparent:true,opacity:0,depthTest:false,side:THREE.DoubleSide}));cue.renderOrder=9;cue.visible=false;scene.add(cue);
 // the pace between pitches: w = the pitcher's wait before he goes, r = how long a result stays up
 const PACE=[['Relaxed',3.6,2.2],['Normal',2.5,1.7],['Quick',.9,1.0]];let pace=1;try{pace=clamp(+(localStorage.getItem('bfsbbpace')??1),0,2)|0}catch(e){}const PW=()=>window.__bfs3dAuto?.5:NET?1:PACE[pace][1],PR=()=>window.__bfs3dAuto?1:NET?1.2:PACE[pace][2];let lastUp='',hold=0;
 const lt=document.createElement('div');lt.className='bblt';S.ui.appendChild(lt);
 // who is coming up: his number, position, tools and his day so far
 const introBat=()=>{const b=g.half,i=g.up[b],k=b+'-'+i+'-'+g.inn+'-'+g.outs+'-'+g.hits[b];if(g.b||g.s||lastUp===k)return 0;lastUp=k;const h=T[b].hit[i],x=g.box[b][i]||{};lt.innerHTML=`<i style="background:${T[b].c1}">${E(h.no??'')}</i><div><b>${E(h.n)}</b><small>${E(h.pos)} · Bats ${HT.st.left?'left':'right'} · ${x.ab?`${x.h} for ${x.ab} today`:'first time up'}</small></div><dl><dt>CON</dt><dd>${Math.round(h.con)}</dd><dt>POW</dt><dd>${Math.round(h.pow)}</dd><dt>SPD</dt><dd>${Math.round(h.spd)}</dd></dl>`;lt.classList.add('show');clearTimeout(lt._t);lt._t=setTimeout(()=>lt.classList.remove('show'),2600);return .9};
 const pw=S.charge({fill:.95,label:'HOLD · LET GO IN THE GREEN'});
 const bar=document.createElement('div');bar.className='bbpick';S.ui.appendChild(bar);
 const showPicks=()=>{const P=who(1-g.half,'P');if(!typ||!P.mix.includes(typ))typ=P.mix[0];bar.innerHTML=P.mix.map((k,i)=>`<button type="button" data-k="${k}" class="${k===typ?'on':''}"><b>${PITCH[k].n}</b><small>${Math.round(B.pitchOf(P,k,B.tired(P,g.pc[1-g.half])).v)} mph${S.touch?'':` · <u data-code="Digit${i+1}">${i+1}</u>`}</small></button>`).join('');bar.classList.add('show');bar.querySelectorAll('button').forEach(b=>b.onclick=e=>{e.stopPropagation();pick(b.dataset.k)})};
 const pick=k=>{typ=k;bar.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.k===k))};
 const opt=document.createElement('div');opt.className='bbopt';S.ui.appendChild(opt);
 const showOpts=()=>{const L=[];if(NET){if(batting())L.push(['mode',mode==='pow'?'Power swing':mode==='con'?'Contact swing':'Normal swing']);else{opt.classList.remove('show');return}}else if(mineNow()){if(batting()){L.push(['mode',mode==='pow'?'Power swing':mode==='con'?'Contact swing':'Normal swing']);if(g.on.some(x=>x!=null))L.push(['dare','Runners: '+['safe','normal','bold'][dare]]);const s=stealer();if(s)L.push(['steal',steal?`${ORD(s)==='1st'?'':''}Steal is on`:`Steal ${s===1?'2nd':'3rd'}`])}else{L.push(['in3',cfg.in3?'Infield in':'Infield normal']);for(const b of [1,2,3])if(g.on[b-1]!=null&&pick_<3){L.push(['pick'+b,`Throw to ${['','1st','2nd','3rd'][b]}`])}}}
  if(!NET){L.push(['pace','Pace: '+PACE[pace][0].toLowerCase()]);L.push(['skip',`Skip to the ${g.half?'next inning':'bottom'}`])}opt.innerHTML=L.map(([k,t])=>`<button type="button" data-o="${k}" class="${k==='steal'&&steal||k==='mode'&&mode?'on':''}">${t}</button>`).join('');opt.classList.add('show');
  opt.querySelectorAll('button').forEach(b=>b.onclick=e=>{e.stopPropagation();const k=b.dataset.o;if(k==='skip'){skipHalf();return}if(/^pick/.test(k)){pickoff(+k[4]);return}if(k==='pace'){pace=(pace+1)%3;try{localStorage.setItem('bfsbbpace',pace)}catch(x){}showOpts();return}if(phase!=='wait'&&phase!=='aim')return;if(k==='mode')mode=mode===''?'pow':mode==='pow'?'con':'';if(k==='dare')dare=(dare+1)%3;if(k==='steal')steal=steal?0:stealer();if(k==='in3'){cfg.in3=!cfg.in3;setField()}showOpts()})};
 const stealer=()=>g.on[0]!=null&&g.on[1]==null?1:g.on[1]!=null&&g.on[2]==null?2:0;
 const kd=e=>{if(!S.alive)return;if(phase==='aim'&&/^Digit[1-5]$/.test(e.code)){const P=who(1-g.half,'P'),k=P.mix[+e.code.slice(5)-1];if(k)pick(k)}if(e.code==='KeyE'&&batting()&&phase==='wait'){mode=mode===''?'pow':mode==='pow'?'con':'';showOpts()}
   const q={KeyR:batting()?'steal':'in3',KeyT:'dare'}[e.code],b=q&&!e.repeat&&opt.querySelector(`[data-o=${q}]`);if(b&&opt.classList.contains('show'))b.click()};addEventListener('keydown',kd);{const stop0=S.stop;S.stop=()=>{removeEventListener('keydown',kd);stop0()}}
 const toScreen=S.screen;
 // the bat goes where the pointer is: the marker follows it, and a click swings right there
 const aimBat=p=>{const w=S.onWall(p,0);ring.position.set(clamp(w.x,-.8,.8),clamp(w.y,.12,1.6),.01)};
 S.onHover=p=>{if(batting()&&(phase==='wait'||phase==='pitch')&&!sw){aimBat(p);ring.visible=true}else if(!batting()&&phase==='aim'&&!pw.on){const w=S.onWall(p,.22);if(w.x>-.75&&w.x<.75&&w.y>.05&&w.y<1.6){aimT.x=clamp(w.x,-.5,.5);aimT.y=clamp(w.y,.25,1.35)}}};
 const ballAt=t=>pt.p0.clone().addScaledVector(pt.v0,t).addScaledVector(pt.a,.5*t*t);
 // ---- cameras
 const camLook=V(0,1,-12),camTo=(p,l,k)=>{camera.position.lerp(p,k);camLook.lerp(l,k);camera.lookAt(camLook)};
 const batView=()=>camera.aspect<.9?[V(-.42,1.8,5.0),V(-.5,.9,-12)]:[V(.12,1.62,5.4),V(-.62,.92,-12)];
 // the centre-field camera every broadcast uses: a long lens, a little toward left field, so the pitcher, hitter and catcher line up
 const pitView=()=>camera.aspect<.9?[V(-2.6,8.6,-64),V(-.30,.72,0)]:[V(-4.2,7.4,-64),V(-.30,-.20,0)];
 const setCam=()=>{const bv=batting(),v=bv?batView():pitView();if(bv&&HT.st.left){v[0].x*=-1;v[1].x*=-1}camera.position.copy(v[0]);camLook.copy(v[1]);camera.lookAt(camLook);FL.C.a.obj.visible=ump.obj.visible=!bv;zoneL.position.z=bv?0:.22;zoneL.material.opacity=bv?.3:.7;if(bv)S.lens(camera.aspect<.9?38:26,30*(camera.aspect<.9));else S.lens(camera.aspect<.9?5.4:5.0,camera.aspect<.9?3.3:0);S.cut()};
 const kh=V(0,1.95,0);S.keep=()=>null||(phase==='play'?[]:batting()?[batter.obj.position,batter.obj.position.clone().add(kh),pitcher.obj.position,pitcher.obj.position.clone().add(kh)]:[]);
 // ---- a new batter, a new pitch
 let np0=0;
 const ready=()=>{if(g.over){finish();return}const kp=keepPick;keepPick=null;const f=1-g.half;B.arm(g,T[f],f);BZ.reset();ball.visible=false;hitF=res=pt=sw=null;fast=1;{const h=T[g.half].hit[g.up[g.half]];HT.who(hitterStyle(h.n,{left:h.bats?h.bats==='L':undefined}))}if(np0++)S.blink();HT.stance(.35);batUp();uniforms();{const p=who(f,'P');P0=onMound(pitcher,pitcherStyle(p.n,{on:g.on.some(x=>x!=null),left:p.throws?p.throws==='L':undefined}))}setField();setCam();paintBug();if(steal&&stealer()!==steal)steal=0;squared=false;live=null;pick_=0;lead=0;csteal=0;S.pad('act4',{off:!batting(),label:'BUNT'});
  if(!batting()&&!NET&&LV>1&&stealer()){// he is thinking about it: the faster he is and the better the level, the more often. Watch his lead
   const k=stealer(),h=T[g.half].hit[g.on[k-1]],s=seedOf(h.n+g.inn+'.'+g.pc[1-g.half]+'.'+g.up[g.half]);if(s%100<(h.spd-48)*.45*(.4+D)&&g.outs<3&&g.b<3)csteal=k}
  if(NET){np++;netO=null;netS=S.t;if(NET.left()){left();return}}
  if(cfg.save&&!demo)cfg.save(JSON.parse(JSON.stringify({...g,mem:null})));
  if(!mineNow()&&!window.__bfs3dAuto){skipHalf(true);return}if(kp){pick_=kp[0];csteal=kp[1]}showOpts();waitT=S.t;hold=introBat();
  if(batting()){phase='wait';bar.classList.remove('show');S.pad('act',{off:false,label:'SWING'});S.stick(true);ring.visible=!S.touch||S.joy.used;ring.material.color.set('#facc15');S.cursor('crosshair');cue.visible=false;if(g.b+g.s===0&&g.pc[1-g.half]<3)S.tip(S.touch?'Tap where the ball will cross the plate, or steer the marker and press SWING':'The bat goes where your mouse is. Click to swing there')}
  else{S.stick(true);phase='aim';aimT=aimT||{x:0,y:.7};showPicks();ring.visible=true;ring.material.color.set('#38bdf8');ring.position.set(aimT.x,aimT.y,.22);const P=who(f,'P'),tr=B.tired(P,g.pc[f]),w=lerp(.13,.05,D)+P.ctl/99*.07-tr*.05;pw.g=[.86-w,.86+w*.55];pw.zones([[Math.max(0,pw.g[0]-.14),pw.g[0],'amber'],[pw.g[0],pw.g[1],'green'],[pw.g[1],1.15,'red']]);S.pad('act',{off:false,label:'PITCH'});S.cursor('');S.tip(S.touch?'Stick aims, pick a pitch, hold PITCH':'Point to aim, 1-4 pick, hold Space to pitch');if(NET)S.clock(25,()=>{if(phase==='aim'){pw.hide();yourPitch(pw.g[0]-.05)}},'PITCH')}};
 const left=()=>{if(phase==='done')return;S.call('THEY LEFT','gold','The game is yours');finish(1)};
 const deliver=(type,x,y,q=1)=>{const f=1-g.half,P=who(f,'P'),p=B.pitchOf(P,type,B.tired(P,g.pc[f])),k=speed();const tgt=V(x,y,0),v=p.v*.44704*k,T_=P0.distanceTo(tgt)/v,s2=k*k;const a=V(p.brk[0]*s2*q,(p.brk[1]-G)*s2,0),v0=tgt.clone().sub(P0).sub(a.clone().multiplyScalar(.5*T_*T_)).divideScalar(T_);
  if(csteal&&!batting()&&g.on[csteal-1]!=null&&g.on[csteal]==null)steal=csteal;
  pt={type,p,x,y,inZ:B.inZone(x,y),p0:P0.clone(),v0,a,T:T_,t:-1.25,thrown:false};phase='pitch';ring.visible=batting()&&(!S.touch||S.joy.used);S.tip('')};
 const cpuThrow=()=>{const b=g.half,w=B.cpuPitch(who(1-b,'P'),T[b].hit[g.up[b]],g,mem,D);deliver(w.type,w.x,w.y)};
 const yourPitch=v=>{const f=1-g.half,P=who(f,'P'),[a,b]=pw.g,off=v<a?(a-v)/.3:v>b?(v-b)/.18:0;let k=clamp(off,0,1.2),x=aimT.x,y=aimT.y;
  // miss the green and it leaks: too soft and it hangs over the middle, too hard and it sails away from where you aimed
  if(v<a){x=lerp(x,0,k*.7);y=lerp(y,.80,k*.7)}else if(v>b){const s=Math.sign(x||1);x+=s*k*.26;y+=k*.24}
  S.grade(k===0?'PAINTED':k<.35?'CLOSE':v<a?'HANGER':'OVERTHROWN',k===0?'perfect':k<.35?'good':'bad',k===0?PITCH[typ].n+' right where you wanted it':v<a?'Too soft: it drifts over the plate':'Too much: it gets away from you');
  bar.classList.remove('show');throwNow(typ,clamp(x,-.75,.75),clamp(y,.12,1.6))};
 // online the pitch goes to the other player first, and is seen here once his swing is known
 const throwNow=(k,x,y)=>{if(!NET){deliver(k,x,y);return}S.clock(0);x=+x.toFixed(3);y=+y.toFixed(3);netS=S.t;phase='sent';ring.visible=false;netO={k,x,y};NET.send(np,[k,x,y].join(','));S.tip(`On its way to ${NET.name}`)};
 const netTick=()=>{if(phase==='wait'&&!pt&&S.t-waitT>hold){const q=NET.got(np);if(q){const [k,x,y]=q.split(','),ok=PITCH[k];deliver(ok?k:'FB',clamp(+x||0,-.75,.75),clamp(+y||.7,.1,1.6))}else if(S.t-netS>4)S.tip(`${NET.name} is picking a pitch`)}
  else if(phase==='sent'){const q=NET.reply(np);if(q){const [w,ev,la,phi,sq,e]=q.split(','),c={ev:clamp(+ev||60,20,125),la:clamp(+la||0,-65,82),phi:clamp(+phi||0,-170,170),sq:clamp(+sq||0,0,1)},s={e:clamp(+e||0,-.09,.09)};pt=null;const O=netO;deliver(O.k,O.x,O.y);if(w==='b')c.bunt=1;pt.o=w==='h'||w==='b'?{swing:true,s,hit:c}:w==='f'?{swing:true,s,tip:{...c,foul:true}}:w==='s'?{swing:true,s}:{swing:false};S.tip('')}}
  if((phase==='wait'||phase==='sent')&&NET.left())left()};
 const tellHit=(w,c,e=0)=>{if(NET&&batting())NET.answer(np,[w,...(c?[c.ev,c.la,c.phi,c.sq]:[0,0,0,0]),e.toFixed(3)].join(','))};
 // ---- your swing
 const doSwing=(p,m=mode)=>{if(phase!=='pitch'||!batting()||sw||squared||HT.bu>.1||!pt||pt.t<-.2)return;const sc=toScreen(ballAt(pt.T)),dy=(p.y-sc.y)/(sc.h*.1);sw={t:0,at:pt.t+SWING,dx:(p.x-sc.x)/(sc.h*.16)*.7,dy:dy*.62,b0:HT.bt,m};HT.swinging=true;if(p.w)aimBat(p);const off=Math.hypot(sw.dx,sw.dy);HT.aim(off<1.1?ballAt(pt.T).add(V(0,-clamp(dy,-2,2)*.09,0)):ring.position.clone());ring.visible=true;ring.material.color.set('#f8fafc');cue.visible=false;SND.swish()};
 S.onDown=p=>{if(phase==='play'){if(!S.touch)press();return}if(phase==='res'){waitT-=1;return}if(batting())doSwing(p);else if(phase==='aim')drag=p};let drag=null;
 S.onMove=p=>{if(phase!=='aim'||!drag||batting())return;const k=1/(p.h*.17);aimT.x=clamp(aimT.x-(p.x-drag.x)*k*1.1,-.5,.5);aimT.y=clamp(aimT.y-(p.y-drag.y)*k*1.1,.25,1.35);drag=p};S.onUp=()=>{drag=null;if(S.touch&&phase==='play'&&S.t-flk>.4)press()};
 // ---- choices while the ball is in play: they go back into the same rules, which work the rest of it out again from that moment
 let squared=false,live=null,flk=-9,pick_=0,lead=0,csteal=0;const free=()=>!NET&&!window.__bfs3dAuto&&phase==='play'&&res&&res.kind!=='FOUL'&&!hitF.F.hr&&!hitF.F.rule;
 const again=()=>{const old=res,f0=old.fielder;res=B.play(hitF.F,hitF.run,hitF.def,{...hitF.o,now:ptm,prev:throws.filter(x=>x.t0<=ptm).map(({t0,t1,from,to,walk})=>({t0,t1,from,to,walk}))});for(const r of res.who)if(r){const q=old.who[r.k];if(q)for(const n of ['go_','run','sl','A','off','gone','hk'])if(q[n]!==undefined)r[n]=q[n];/* he is going on: up and running again */if(q&&q.segs.length&&r.segs.length&&lastSeg(q).b!==lastSeg(r).b)r.sl=r.hk=r.run=0}
  throws=res.throws.map(x=>throws.find(y=>y.to===x.to&&Math.abs(y.t0-x.t0)<.02)||{...x});if(res.fielder!==f0)jobs();else if(FL[f0]&&ptm<res.tf){[FL[f0].tx,FL[f0].tz]=behind(res.spot)}};
 // the button on defence: he leaves his feet for it. In time and he reaches a metre more; too soon and he is on the grass as it goes by
 const press=()=>{const a=live&&live.dive;if(free()&&!batting()&&a&&!a.used&&ptm<a.t){a.used=1;const l=a.t-ptm;if(l<.46&&l>.04){hitF.o.boost={pos:a.pos,r:1.15};again();S.pop('GOT THERE',V(res.spot[0],1.6,res.spot[1]),'good');S.haptic(25);S.slowmo(.5,.5)}else{const f=FL[a.pos];if(l>.46&&l<1.1){f.down=ptm+1.2;f.a.play('idle',.1);setPose(f.a,{},0);dive(f.a,.30,{rate:1.1})}S.pop(l>.46?'TOO SOON':'TOO LATE',V(f.a.obj.position.x,1.9,f.a.obj.position.z),'bad')}return}if(ptm>.8&&!(a&&!a.used&&ptm<a.t))fast=3.2};
 const BN=['','FIRST','SECOND','THIRD','HOME'],lastSeg=r=>r.segs[r.segs.length-1];
 S.skill=(x,y)=>{flk=S.t;
  // thinking better of it: the wrists stop
  if(phase==='pitch'&&batting()&&sw&&!sw.cpu&&!sw.done&&!sw.bunt){if(sw.t<.085){sw=null;HT.stance(.12);ring.visible=false;pt.chk=1;S.grade('CHECKED SWING','ok','He held up')}else S.grade('HE WENT','bad','Too late to hold it');return}
  if(phase==='aim'&&!S.touch&&!NET&&!pw.on){const b=y<-.6?2:x<0?1:3;if(g.on[b-1]!=null)pickoff(b);return}
  if(phase==='wait'&&batting()&&!NET&&y>.6&&stealer()){steal=steal?0:stealer();showOpts();return}
  if(!free())return;
  if(!batting()){// where to throw it, as you see it from behind home
   const b=y>.6?2:y<-.6?4:x>0?1:3;if(throws.some(q=>q.t0<=ptm&&!q.walk)||res.catch&&!g.on.some(q=>q!=null))return;hitF.o.to=b;again();S.pop(`TO ${BN[b]}`,V(BASE[b%4][0],1.8,BASE[b%4][1]),'good');S.haptic(10);return}
  const R_=res.who.filter(r=>r&&r.segs.length&&!r.gone&&!(r.out!=null&&ptm>r.out));
  if(Math.abs(x)>.6){// going in hard with the tag coming: he throws his body away from it
   const r=R_.find(r=>{const s=lastSeg(r),l=s.t1-ptm;return l>0&&l<.75&&throws.some(q=>q.to===s.b)&&s.b!==1});if(r&&!r.hk){const l=lastSeg(r).t1-ptm,ok=l<.42&&l>.06;r.hk=Math.sign(x);if(ok){(hitF.o.hook||(hitF.o.hook={}))[r.k]=.14;again()}S.pop(ok?'HOOK SLIDE':'TOO SOON',V(BASE[lastSeg(r).b%4][0],1.8,BASE[lastSeg(r).b%4][1]),ok?'good':'bad');return}}
  if(res.catch||res.inf||res.outs&&!res.thrown)return;const S_=hitF.o.sent||(hitF.o.sent={});
  if(y>.4){// send him: the man furthest on who has open grass in front of him
   for(const r of R_.sort((a,b)=>b.k-a.k)){const s=lastSeg(r);if(s.b>=4||ptm>s.t1+1.2)continue;if(R_.some(q=>q!==r&&lastSeg(q).b===s.b+1))continue;S_[r.k]=s.b+1;again();S.pop(`GO! ${BN[s.b+1]}`,V(BASE[(s.b+1)%4][0],1.8,BASE[(s.b+1)%4][1]),'good');S.haptic(15);return}}
  else if(y<-.4){let n=0;for(const r of R_){const c=r.segs.find(s=>ptm<s.t1)||lastSeg(r);if(c!==lastSeg(r)){S_[r.k]=c.b;n=1}}if(n){again();S.pop('HOLD UP',V(0,2,-20),'good')}}};
 S.act4={down:()=>{if(batting()&&(phase==='wait'||phase==='pitch')&&!sw){squared=true;HT.bt=SET}},up:()=>{if(!sw)squared=false}};S.keys={KeyF:'act4'};
 // over to first (or second, or third): the ball against his way back. A man leaning the other way is caught; a man who is not is back in time
 const pickoff=b=>{if(phase!=='aim'||NET||g.on[b-1]==null||pick_>2)return;pick_++;phase='pick';bar.classList.remove('show');opt.classList.remove('show');ring.visible=false;S.tip('');pw.hide();const a=RN[b],A=a.obj.position.clone(),Q=BASE[b],d0=Math.hypot(A.x-Q[0],A.z-Q[1]),m=FL[b===1?'1B':b===2?'SS':'3B'],M0=m.a.obj.position.clone(),T1=.98,back=.24+d0/4.55,out=back>T1,t0=S.t;
  pitcher.obj.rotation.y=Math.atan2(Q[0],Q[1]-pitcher.obj.position.z);throwIt(FL.P,'P',.36);a.moveOut&&a.moveOut(.05);let st=0,hp=null;ball.visible=true;{/* over the pitcher's shoulder, at the bag */const px=0,pz=pitcher.obj.position.z,dx=Q[0]-px,dz=Q[1]-pz,l=Math.hypot(dx,dz)||1;camera.position.set(px-dx/l*6.2-dz/l*1.7,2.7,pz-dz/l*6.2+dx/l*1.7);camLook.set(Q[0]*.92,1.0,pz+dz*.92);camera.lookAt(camLook);S.lens(camera.aspect<.9?46:30,26);S.cut()}setPose(m.a,{},0);
  after=()=>{const t=S.t-t0,u=clamp(t/.80,0,1);m.a.obj.position.set(lerp(M0.x,Q[0]+(b===1?-.55:b===2?.5:.55),u),0,lerp(M0.z,Q[1]+(b===2?.35:.45),u));if(u<1){runs(m.a,6.5);face(m.a,Q[0]*1.01,Q[1]*1.01)}else if(!st){st=1;m.a.moveOut(.1);m.a.play('idle',.1);setPose(m.a,P2.chest,1);face(m.a,0,MOUND)}
   if(t<.42)inHand(pitcher,pitcher.st&&pitcher.st.left,ball.position);else{if(!hp){hp=ball.position.clone();SND.swish()}const v=clamp((t-.42)/(T1-.42),0,1);ball.position.lerpVectors(hp,V(Q[0],.9,Q[1]),v);ball.position.y+=Math.sin(v*Math.PI)*.5}
   const r=clamp((t-.24)/(back-.24),0,1);a.obj.position.set(lerp(A.x,Q[0],r*.86),0,lerp(A.z,Q[1],r*.86));if(t>.24&&r<1){if(!a.pk){a.pk=1;setPose(a,{},0)}if(r<.55){runs(a,4.6);face(a,Q[0]*1.01,Q[1]*1.01)}else if(a.pk===1){a.pk=2;dive(a,.22,{rate:1.1,end:.02,fade:.12})}}
   if(t>Math.max(T1,back)+.55){after=null;a.pk=0;a.moveOut&&a.moveOut(.1);SND.thud();if(out){g.on[b-1]=null;g.outs++;csteal=0;say('PICKED OFF!','gold',`${T[g.half].hit[g.up[g.half]]?'He was leaning the wrong way':''}`);SND.cheer(.9);fans.cheer(.6)}else say('BACK IN TIME','',pick_===2?'One more, and it has to get him':'Two throws over, then it has to get him');
    if(!out&&pick_>2){g.on[b]=g.on[b-1];g.on[b-1]=null;if(b===3){g.on[2]=null;g.score[g.half]++}say('BALK','bad','The third throw over did not get him: he takes the next base')}const p_=pick_,c_=out?0:csteal;paintBug();phase='res';waitT=S.t-PR()+.9;keepPick=[p_,c_]}}};let keepPick=null;
 S.act={down:()=>{if(phase==='play'){press();return}if(phase==='res'){waitT-=1;return}if(batting()){const sc=toScreen(S.touch&&!S.joy.used?ballAt_():ring.position);doSwing(sc)}else if(phase==='aim'){S.tip('');bar.classList.remove('show');pw.start()}},up:()=>{if(pw.on)yourPitch(pw.stop())}};
 // the SWING button on a phone swings level through the middle of the zone nearest the ball: easier, but never perfect
 const ballAt_=()=>{const b=pt?ballAt(pt.T):V(0,.78,0);return V(clamp(b.x*.6,-.2,.2),clamp(lerp(b.y,.78,.35),.5,1.05),0)};
 S.act2={down:()=>{if(batting()&&phase==='pitch')doSwing(toScreen(S.touch&&!S.joy.used?ballAt_():ring.position),'pow')}};S.pads([{a:'act',label:'SWING'},{a:'act4',label:'BUNT'}]);
 // a left-handed hitter pulls the ball to right, not left
 const lefty=c=>c&&HT.st.left?{...c,phi:-c.phi}:c;
 // ---- what a pitch led to
 const say=(big,cls,sub)=>S.call(big,cls,sub);
 const outcome=(what,look)=>{const b=g.half,mine=b===U,h=T[b].hit[g.up[b]],r=B.pitched(g,what);phase='res';waitT=S.t+.2;
  if(r==='k'){say(look?'STRUCK OUT LOOKING':'STRIKE THREE',mine?'bad':'gold',`${h.n} · ${PITCH[pt.type].n}, ${Math.round(pt.p.v)} mph`);waitT+=.9;if(!mine)SND.cheer(.8);mem={v:mem.v}}
  else if(r==='walk'){say('BALL FOUR',mine?'good':'bad',`${h.n} walks`);waitT+=.8;mem={v:mem.v}}
  else say(what==='foul'?'FOUL':what==='ball'?'BALL':look?'CALLED STRIKE':'SWING AND A MISS',what==='ball'?(mine?'good':'bad'):(mine?'bad':'good'),`${PITCH[pt.type].n}, ${Math.round(pt.p.v)} mph · ${g.b}-${g.s}`);
  paintBug();if(steal&&what!=='foul'&&r!=='walk'&&g.outs<3)runSteal();else steal=0};
 // a steal: his jump and his speed against the pitch, the catcher's arm and the throw. No dice
 // a slide into N from A: t since he went down, up as he pops up again
  const slideTo=(a,A,N,t,up,dt)=>{const l=Math.hypot(N[0]-A[0],N[1]-A[1])||1,dx=(N[0]-A[0])/l,dz=(N[1]-A[1])/l,q=clamp(t/.42,0,1),w=1-up,k=.92*q*q*(3-2*q)*w*w*(3-2*w),p=a.obj.position,yaw=Math.atan2(dx,dz);if(up>=1){a.sl_=0;slideOver(a,yaw);return}a.sl_=1;slideFeet(a,{x:p.x-dx*k,z:p.z-dz*k,yaw,t,up,dt})};
  let stl=0;
  const runSteal=()=>{const k=steal;steal=0;const b=g.half,i=g.on[k-1];if(i==null)return;const h=T[b].hit[i],c=who(1-b,'C'),tR=.35+(B.LEG-4.4)/B.runSpeed(h.spd),tC=1.3+(PITCH[pt.type].k<.9?.07:0)+2.06-(c.glv||50)*.0022+(k===2?-.12:0),ok=tR<tC;const a=RN[k],A=a.obj.position.clone(),N=BASE[k+1];a.play('run',.1);setPose(a,{},0);let t0=S.t,tl=t0,sl=0,hp=null,in_=0;const D_=1.5,tb=clamp(D_+(tC-tR),1.16,1.86),CA=FL.C.a,see=CA.obj.visible,f=FL[k===1?'SS':'3B'],l=Math.hypot(N[0],N[1])||1,Z=V(N[0]-N[0]/l*.62,.95,N[1]-N[1]/l*.62);
   // the catcher comes up throwing, the shortstop (or the man at third) is at the bag for it, and he goes in feet first
   f.tx=N[0]-N[0]/l*.42;f.tz=N[1]-N[1]/l*.42;f.st='go';stl=1;if(pt)pt.got=0;ball.visible=true;if(see){CA.yt=null;setPose(CA,{gR:.7},1);CA.rate=14;turnTo(CA,N[0],N[1])}after=()=>{const s=S.t-t0,dt=S.t-tl,u=Math.min(1,s/D_);tl=S.t;ptm=s;a.obj.position.set(lerp(A.x,N[0],u),0,lerp(A.z,N[1],u));if(s<D_-.40){a.obj.rotation.set(0,Math.atan2(N[0]-A.x,N[1]-A.z),0);runs(a,6.8)}else{if(!sl){sl=1;a.moveOut(.1);a.play('idle',.1)}slideTo(a,[A.x,A.z],N,s-D_+.40,clamp((s-D_-.45)/.75,0,1),dt)}
    if(see){turning(CA,dt,12);if(s>.10&&!CA.st0_){CA.st0_=1;throwIt(FL.C,'C',.44)}}
    if(goTo(f,dt,5.2,tb-.14)){if(!in_){in_=1;f.a.yt=null;turnTo(f.a,0,0);f.a.rate=15;mittAt(f.a,s<tb?Z:V(N[0]-(N[0]-A.x)/9,.3,N[1]-(N[1]-A.z)/9),P2.chest)}turning(f.a,dt,12);if(s>tb+.05&&in_===1){in_=2;mittAt(f.a,V(N[0]+(A.x-N[0])*.03,.25,N[1]+(A.z-N[1])*.03),P2.scoop)}}
    if(s<.54){if(see)s<.2?pocket(CA,ball.position):inHand(CA,0,ball.position);else ball.position.set(.3,1.7,.6)}else if(s<tb){if(!hp){hp=ball.position.clone();SND.swish()}const v=(s-.54)/(tb-.54);ball.position.lerpVectors(hp,Z,v);ball.position.y+=Math.sin(v*Math.PI)*1.0;if(v>.85)ball.position.lerp(pocket(f.a),(v-.85)/.15)}else{if(!f.sn){f.sn=1;SND.thud()}pocket(f.a,ball.position)}
    if(s>=Math.max(D_,tb)+.10&&!CA.sd){CA.sd=1;if(ok){g.on[k]=i;g.on[k-1]=null;say('SAFE!',b===U?'gold':'bad',`${h.n} steals ${k===1?'second':'third'} by ${Math.abs(tC-tR).toFixed(2)} s`);SND.cheer(.8)}else{g.on[k-1]=null;g.outs++;say('CAUGHT STEALING',b===U?'bad':'gold',`Out by ${Math.abs(tC-tR).toFixed(2)} s`)}paintBug()}if(s>=Math.max(D_,tb)+1.35){after=null;stl=0;CA.st0_=CA.sd=f.sn=0;waitT=S.t-.2}}};
 // ---- the ball is in play: everybody moves
 let held=false,throws=[],holder=null,cover={},f_cut=false,lens_=40;
 const beginPlay=c=>{const b=g.half,h=T[b].hit[g.up[b]],from=ballAt(pt.T),F=B.flight(c.ev,c.la,c.phi,[from.x,from.y,-.15]);const cpu=b!==U;
  const run=[{spd:h.spd},...g.on.map(q=>q==null?null:{spd:T[b].hit[q].spd})],def=B.defense({hit:T[1-b].hit,pit:[who(1-b,'P')]}),o={outs:g.outs,dare:cpu||NET?1:dare,in3:cfg.in3,bunt:c.bunt};res=B.play(F,run,def,o);hitF={F,c,h,run,def,o,ft:Math.round(B.carry(c.ev,c.la,c.phi,[from.x,from.y,-.15]))};
  S.stick(false);phase='play';ptm=0;ball.visible=true;BZ.reset();S.pad('act4',{off:true});if(c.bunt)SND.tone(520,.05,.12);else{SND.crack();S.shake(.05)}if(c.sq>.8&&c.la>8)S.slowmo(.4,.4);ring.visible=spot.visible=false;opt.classList.remove('show');bar.classList.remove('show');S.tip('');if(!batting())FL.C.a.obj.visible=ump.obj.visible=true;
  // jobs: one man fields it, the others go to the bases (and the outfielders toward the ball)
  jobs();
  // is there a man who could get to it if he threw himself at it, and would it make a difference?
  live={dive:null};if(free()&&!batting()&&res.kind!=='HR'){let bst=null;for(const p of ['P','1B','2B','3B','SS','LF','CF','RF']){const q=B.play(F,run,def,{...o,boost:{pos:p,r:1.15}});if(q.fielder===p&&q.tf<res.tf-.06&&(q.outs>res.outs||q.runs<res.runs)&&(!bst||q.tf<bst.t))bst={pos:p,t:q.tf,x:q.spot[0],z:q.spot[1]}}live.dive=bst;if(bst&&!live.told){live.told=1;S.tip(S.touch?'Tap as it reaches him: he dives':'Space as it reaches him: he dives')}}
  else if(batting()&&free()&&res.outs===0&&!res.inf&&told_<4){told_++;S.tip(S.touch?'Flick up: send the runner. Flick down: hold him':'I sends the runner for another base, K holds him')}
  lens_=camera.fov;holder=null;throws=res.throws.map(x=>({...x}));camK=0};let told_=0;
 const throws_=()=>res&&res.throws||[];
  // he stands a short step behind where the ball comes down, so it comes to his mitt and not to his chest
  const behind=s=>{const l=Math.hypot(s[0],s[1])||1,b=Math.min(.42,l*.2);return [s[0]+s[0]/l*b,s[1]+s[1]/l*b]};
  const jobs=()=>{const F=hitF.F,c=hitF.c;cover={};const fd=res.fielder,inf=/^(2B|SS)$/;cover[1]=fd==='1B'?'P':'1B';cover[2]=fd==='SS'||fd==='CF'&&c.phi>0||fd==='RF'?(fd==='SS'?'2B':'SS'):fd==='2B'?'SS':c.phi>0?'SS':'2B';cover[3]=fd==='3B'?'SS':'3B';if(cover[3]===cover[2])cover[2]='2B';cover[4]=fd==='C'?'P':'C';
  for(const p in FL){const f=FL[p];if(f.st!=='run')f.st='go';f.base=0;f.done=f.thr=f.st2=f.dv=0;f.down=0;const k=Object.keys(cover).find(k=>cover[k]===p);if(k&&p!==fd){f.base=+k;const q=BASE[k%4];const dx=(k==1?-.62:k==3?.62:k==4?-.75:0),dz=(k==2?.55:k==4?.35:k==1||k==3?-.12:0);f.tx=q[0]+dx;f.tz=q[1]+dz;if(k==4&&!throws_().some(x=>x.to===4)){f.tx=f.hx;f.tz=f.hz}}else if(p!==fd){const lp=F.P[F.P.length-1],e=/F$/.test(p)?.45:.12;f.tx=lerp(f.hx,clamp(lp[0],-70,70),e);f.tz=lerp(f.hz,clamp(lp[2],-100,-8),e)}else{[f.tx,f.tz]=behind(res.spot)}}};
 // the camera cuts to high behind home as the ball leaves the bat (from the centre-field view that is a real cut, so it waits a beat)
 const smooth=u=>u*u*(3-2*u);
 const runs=(a,v)=>{if(v<2.4){if(a.mv&&!a.mv.out)a.moveOut(.15);a.stride(v)}else{a.play('idle');a.gait(v>5.4?'dash':v>3.4?'run5':'jog',v)}};
 // how a fielder gets rid of it: a snap throw across the infield, a harder sidearm one from a middle infielder, everything he has from the outfield
 const throwIt=(f,p,l)=>{const a=f.a,lf=p==='P'&&a.st&&a.st.left,of=/F$/.test(p);a.st0=1;a.move((of?'pitch':/^(2B|SS)$/.test(p)?'sling':p==='P'||p==='C'?'pitch':'toss')+(lf?'_m':''),{at:-l,rate:1,end:.45,root:.2,fade:.16})};
 const goTo=(f,dt,vmax,tArr)=>{const a=f.a,p=a.obj.position,dx=f.tx-p.x,dz=f.tz-p.z,d=Math.hypot(dx,dz);if(d<.12){if(f.st==='run'){f.st='there';a.play('idle',.15);a.moveOut&&a.moveOut(.18)}return true}let v=vmax;if(tArr!=null){const l=tArr-ptm;v=l>.02?Math.min(vmax*1.5,d/l):vmax*1.5}const s=Math.min(d,v*dt);p.x+=dx/d*s;p.z+=dz/d*s;p.y=moundH(p.x,p.z);if(f.st!=='run'){f.st='run';setPose(a,{},0)}runs(a,v);a.look=ball.position;if(d>.7||v>2.2){a.yt=null;const y=Math.atan2(dx,dz);a.obj.rotation.y+=clamp(Math.atan2(Math.sin(y-a.obj.rotation.y),Math.cos(y-a.obj.rotation.y))*Math.min(1,dt*12),-8*dt,8*dt)}return false};
 const gloveAt=(a,v)=>a===pitcher&&a.st.left?a.bones.RightHandMiddle1.getWorldPosition(v||V(0,0,0)):a.bones.LeftHandMiddle1?a.bones.LeftHandMiddle1.getWorldPosition(v||V(0,0,0)):a.obj.position;
 const onPlay=dt=>{ptm+=dt*fast;const F=hitF.F,R=res,t=ptm,fd=R.fielder&&FL[R.fielder];
  // the ball: in the air or on the grass, then in a glove, then thrown
  let bp=null;held=false;const cur=throws.find(x=>t>=x.t0&&t<x.t1),past=throws.filter(x=>t>=x.t1).pop();
  if(!fd||t<R.tf){const q=B.ballAt(F,t);bp=V(q[0],q[1],q[2]);if(t<1.7)BZ.add(bp)}
  else if(cur&&!cur.walk){const A=cur.A||(cur.A=ball.position.clone()),q=BASE[cur.to%4],Z=cur.Z||(cur.Z=(()=>{const f=FL[cover[cur.to]];if(!f)return V(q[0],1.35,q[1]);const l=Math.hypot(A.x-f.tx,A.z-f.tz)||1,r=cur.to===1?.92:.55;return V(f.tx+(A.x-f.tx)/l*r,cur.to===1?1.22:1.32,f.tz+(A.z-f.tz)/l*r)})()),u=(t-cur.t0)/(cur.t1-cur.t0),d=A.distanceTo(Z);bp=A.clone().lerp(Z,u);bp.y+=Math.sin(u*Math.PI)*Math.min(4,d*d*.0011);if(u>.80&&FL[cover[cur.to]]&&FL[cover[cur.to]].st2){const e=(u-.80)/.20;bp.lerp(pocket(FL[cover[cur.to]].a),e*e*(3-2*e))}if(!cur.snd){cur.snd=1;SND.swish()}}
  else{held=true;const f=past?FL[cover[past.to]===undefined?'1B':cover[past.to]]:fd;const nx=throws.find(x=>x.t0>t);bp=nx&&nx.t0-t<.4?inHand(f.a,f===FL.P&&pitcher.st.left):pocket(f.a);if(past&&!past.snd2){past.snd2=1;SND.thud()}}
  ball.position.copy(bp);ball.rotation.x+=dt*30;
  if(t>.30&&!FL.C.a.obj.visible)FL.C.a.obj.visible=ump.obj.visible=true;      // (from the batter's camera they are out of the picture until it has climbed)
  // the fielders
  {const q=live&&live.dive,f=q&&FL[q.pos];if(q&&!hitF.o.boost){if(t<q.t&&!f.down){if(!q.own){q.own=[f.tx,f.tz]}f.tx=q.x;f.tz=q.z;if(!q.cue&&q.t-t<.62&&!q.used){q.cue=1;S.pop('DIVE',V(q.x,1.7,q.z),'good')}}else if(q.own){[f.tx,f.tz]=q.own;q.own=null;if(f.st==='there')f.st='run'}if(t>=q.t)S.tip('')}}
  for(const p in FL){const f=FL[p],a=f.a;if(f.down){if(t<f.down){continue}f.down=0;a.moveOut&&a.moveOut(.35);f.st='go'}if(f===fd){
    if(t<R.tf){const re=.3;if(f.dv){// in the air: his run carries him, and the glove gets there with the ball
     const p=a.obj.position,k=Math.min(1,dt*fast/Math.max(.02,R.tf-t));p.x+=(f.dx-p.x)*k;p.z+=(f.dz-p.z)*k}
    else if(t>re){const there=goTo(f,dt*fast,7.6,R.tf-.04);if(there&&f.st!=='wait'){f.st='wait';turnTo(a,0,0)}}
     // the last moment: down for a grounder, up for a fly, full stretch for one he can barely reach
     const l=R.tf-t;if(R.dive&&l<.34&&!f.done){f.done=true;f.dv=1;f.st='wait';const p=a.obj.position;let dx=R.spot[0]-p.x,dz=R.spot[1]-p.z,d=Math.hypot(dx,dz);if(d<.4){const q=B.ballAt(F,Math.max(0,R.tf-.25));dx=R.spot[0]-f.hx;dz=R.spot[1]-f.hz;d=Math.hypot(dx,dz)||1;void q}f.dx=R.spot[0]-dx/d*.95;f.dz=R.spot[1]-dz/d*.95;a.obj.rotation.set(0,Math.atan2(dx,dz),0);a.play('idle',.1);setPose(a,{},0);dive(a,l+.02)}else if(l<.24&&!f.done){f.done=true;const y=B.ballAt(F,R.tf)[1];a.play('idle',.1);a.moveOut(.12);turnTo(a,0,0);a.rate=16;const q=B.ballAt(F,R.tf);mittAt(a,V(q[0],q[1],q[2]),y<.7?P2.scoop:y>1.6?P2.reach:P2.chest)}}
    else{const nx=throws[0];if(f.dv&&t>R.tf+.32){f.dv=0;a.snap(.5);a.mv=null;a.play('idle',.1);setPose(a,P2.scoop,1)}
     if(nx&&nx.walk&&t>R.tf+.15){const q=BASE[1];f.tx=q[0];f.tz=q[1];goTo(f,dt*fast,6.8,nx.t1)}
     else if(nx&&!f.thr&&t>nx.t0-.42){f.thr=1;a.obj.rotation.x=0;const q=BASE[nx.to%4];a.play('idle',.1);turnTo(a,q[0],q[1]);setPose(a,{gR:.7},1);throwIt(f,p,.40)}}}
   else if(live&&live.dive&&live.dive.pos===p&&t<live.dive.t)goTo(f,dt*fast,7.6,live.dive.t+.10);
   else{const c=throws.find(x=>cover[x.to]===p),cn=c&&throws[throws.indexOf(c)+1];const there=goTo(f,dt*fast,p==='P'?5.6:6.6);
    if(cn&&t>c.t1&&!f.thr&&t>cn.t0-.3){f.thr=1;const q=BASE[cn.to%4];turnTo(a,q[0],q[1]);throwIt(f,p,.30)}
    else if(there&&!f.done){f.done=true;a.moveOut(.15);turnTo(a,...(c?c.from:[ball.position.x,ball.position.z]));setPose(a,P2.ready,1)}
    if(c&&there&&t>c.t1-(c.to===1?.42:.36)&&t<c.t1+.1&&c.Z&&!f.st2){f.st2=1;a.rate=13;mittAt(a,c.Z,c.to===1?P2.stretch:P2.chest)}else if(f.st2===1&&t>c.t1+.45&&!f.thr){f.st2=2;setPose(a,P2.ready,1)}}turning(a,dt*fast,10)}
  // the runners
  for(const r of R.who){if(!r)continue;const a=r.k?RN[r.k]:batter;if(r.k===0&&t<.62){HT.bt=Math.min(.72,HT.bt+dt*fast);HT.put();continue}if(r.k===0&&!r.go){r.go=1;HT.drop();batter.snap(.25);batter.mv=null;setPose(batter,{},0);batter.rate=12}
   const sg=r.segs.find(s=>t<s.t1)||r.segs[r.segs.length-1];if(!sg){continue}const st=r.k===0&&sg.a===0?Math.max(sg.t0,.62):sg.t0;const u=clamp((t-st)/(sg.t1-st),0,1);const A=r.k===0&&sg.a===0?[HT.st.left?1.0:-1.0,.1]:sg===r.segs[0]&&r.k?(r.A||(r.A=[a.obj.position.x,a.obj.position.z])):BASE[sg.a%4],N=BASE[sg.b%4];
   if(r.gone){continue}const lx=lerp(A[0],N[0],u),lz=lerp(A[1],N[1],u),mid=[(A[0]+N[0])/2,(A[1]+N[1])/2],cx=mid[0],cz=mid[1]+19.4,cl=Math.hypot(cx,cz)||1,bow=r.segs.length>1?Math.sin(u*Math.PI)*1.6:0;a.obj.position.set(lx+cx/cl*bow,0,lz+cz/cl*bow);if(r.hk&&r.sl){const w=Math.sin(clamp((u-.80)/.2,0,1)*Math.PI*.5)*.55*r.hk,l=Math.hypot(N[0]-A[0],N[1]-A[1]);a.obj.position.x-=(N[1]-A[1])/l*w;a.obj.position.z+=(N[0]-A[0])/l*w}
   if(u>0&&u<1){if(!r.run){r.run=1;setPose(a,{},0);}if(!r.sl)runs(a,r.spd*(R.kind==='HR'?.5:1));{const y0=a.obj.rotation.y;face(a,N[0]+(N[0]-A[0])*.01+cx/cl*bow,N[1]+(N[1]-A[1])*.01+cz/cl*bow);const y1=a.obj.rotation.y,e=Math.atan2(Math.sin(y1-y0),Math.cos(y1-y0));a.obj.rotation.y=y0+clamp(e,-7*dt*fast,7*dt*fast)}/* (he turns out of the box, and round a base, on his feet) */
    // he slides when the throw is coming to his base
    const near=(sg.t1-t)<.42&&sg===r.segs[r.segs.length-1]&&sg.b!==1&&throws.some(x=>x.to===sg.b);if(near&&!r.sl){r.sl=1;r.s0=t;a.moveOut(.1);a.play('idle',.1);SND.tone(210,.2,.04,'sawtooth',80)}}
   // he runs through first: a few strides past the bag, up the line, slowing down
   else if(u>=1&&r.run&&sg===lastSeg(r)&&sg.b===1&&R.kind!=='HR'&&(t-sg.t1)<10/r.spd){const q=t-sg.t1,D=10/r.spd,l=Math.hypot(N[0]-A[0],N[1]-A[1])||1,s=r.spd*(q-q*q/(2*D)),dx=(N[0]-A[0])/l,dz=(N[1]-A[1])/l;a.obj.position.set(N[0]+dx*s-dz*s*.10,0,N[1]+dz*s+dx*s*.10);if(!r.sl)runs(a,Math.max(.5,r.spd*(1-q/D)))}
   else if(u>=1&&r.run&&sg===r.segs[r.segs.length-1]){r.run=0;a.moveOut(.2);a.play('idle',.2);if(!r.sl)setPose(a,'stand',1);if(sg.b===4||r.out!=null&&t>r.out+.6)r.off=t}
   if(r.sl===1){// feet first: his foot is on the bag as he gets there, his seat a leg's length short of it, and he pops up onto it
     const up=clamp((t-sg.t1-.30)/.75,0,1);slideTo(a,A,N,t-r.s0,up,dt*fast);if(up>=1){r.sl=2;setPose(a,'stand',1)}}
    if(r.off&&t>r.off+.7&&r.k){a.obj.visible=false;r.gone=1}}
  // the camera: up behind home, then in on the ball
  camK=Math.min(1,camK+dt*fast*1.5);const bx=ball.position.x,bz=ball.position.z,deep=clamp(-bz/60,0,1),H=R.kind==='HR';
  if(!batting()&&t<.12)return;if(!batting()&&!f_cut){f_cut=true;camera.position.set(.6,3.2,9.5);camLook.set(0,2,-18);lens_=42}
  let th=throws.length&&t>R.tf?BASE[throws[Math.min(throws.length-1,throws.filter(x=>x.t0<t).length)].to%4]:null,far=Math.hypot(bx,bz);
  // the operator zooms: tight on a deep fly and the man under it, wide again for the throw and the runners
  const tight=th&&!H?clamp((R.tf+.9-t)/.9,0,1):1,k3=Math.min(1,dt*fast*(t<.3?2:3)),fv=lerp(40,lerp(R.spot&&Math.hypot(...R.spot)>48?30:24,clamp(1050/(far+14),13,30),tight),smooth(clamp((t-.5)/1.1,0,1)));lens_=lerp(lens_,fv,Math.min(1,dt*fast*2.6));S.lens(lens_,lens_*.8);
  const want=V(clamp(bx*.16,-9,9),lerp(4.5,H?11:9.5,smooth(camK)),lerp(8,13.2,smooth(camK))),look=V(bx*lerp(.8,1,tight),Math.max(1,ball.position.y*(H?.95:.8)),Math.min(-9,bz*lerp(.8,1,tight)));if(th&&!H){const u=(1-tight)*(hitF.o.sent||R.thrown?.94:.62),rn=hitF.o.sent&&R.who.find(r=>r&&hitF.o.sent[r.k]!=null&&!r.gone),rp=rn&&(rn.k?RN[rn.k]:batter).obj.position;if(rp&&t<lastSeg(rn).t1+.6){th=[(th[0]+rp.x)/2,(th[1]+rp.z)/2]}look.x=lerp(look.x,th[0],u);look.z=lerp(look.z,Math.min(th[1],-4),u);look.y=lerp(look.y,1,u)}
  camera.position.lerp(want,k3);camLook.lerp(look,Math.min(1,dt*fast*(t<.3?2.5:4.5)));camera.lookAt(camLook);
  if(H&&!R.said&&t>(F.land||F.P.length*B.DT)-.9){R.said=1;const v=U===g.half;say(g.on.every(x=>x!=null)?'GRAND SLAM!':hitF.ft>=440?'MOONSHOT!':'HOME RUN!',v?'gold':'bad',`${hitF.h.n} · ${hitF.ft} ft · ${hitF.c.ev} mph · ${hitF.c.la}°`);SND.cheer(1.4);if(v){SND.horn();S.haptic([30,30,80]);S.confetti(V(0,3,-14),90)}fans.cheer(1)}
  if(t>R.dur+(H?.4:.15))endPlay()};

 const endPlay=()=>{const b=g.half,mine=b===U,before=g.score[b],R=res,c=hitF.c,h=hitF.h;f_cut=false;if(R.kind==='FOUL'){B.inPlay(g,R);phase='res';waitT=S.t;say('FOUL','good',`${g.b}-${g.s}`);paintBug();return}
  B.inPlay(g,R);mem={v:mem.v};const runs=g.score[b]-before,stat=`${c.ev} mph · ${c.la}°${c.la>8?` · ${hitF.ft} ft`:''}`;let big=NAMES[R.kind]||R.kind,good=/^(1B|2B|3B|HR)$/.test(R.kind);if(R.inf&&R.kind==='1B')big='INFIELD SINGLE';if(R.rule)big='GROUND-RULE DOUBLE';if(R.sac)big='SACRIFICE FLY';if(c.bunt)big=R.outs?(g.outs<3&&g.on.some(x=>x!=null)?'SACRIFICE BUNT':'BUNTED OUT'):'BUNT SINGLE';if(R.thrown)big=R.kind+' · RUNNER OUT AT '+(['','1ST','2ND','3RD','HOME'][R.thrown]);if(R.inside)big='INSIDE THE PARK!';
  if(R.kind!=='HR'||R.inside){say(big,(good||runs)===mine||(good&&mine)?'good':mine?'bad':good?'bad':'gold',`${h.n} · ${runs?`${runs} run${runs>1?'s':''} in · `:''}${stat}`);if(good||runs)SND.cheer(mine?.9:.4)}
  phase='res';waitT=S.t+(R.kind==='HR'?.2:.7);steal=0;paintBug()};
 const nextStep=()=>{f_cut=false;if(g.over){finish();return}if(g.outs>=3){const h=g.half;B.endHalf(g);if(g.over){finish();return}change(h);return}ready()};
 // ---- between halves, and skipping
 const card=(html)=>{const d=document.createElement('div');d.className='bbcard';d.innerHTML=`<div>${html}</div>`;S.ui.appendChild(d);d.addEventListener('pointerdown',e=>e.stopPropagation());return d};
 const lineHtml=()=>{const n=Math.max(g.len,g.inn);return `<div class="bbls"><table><thead><tr><th></th>${Array.from({length:n},(_,i)=>`<th>${i+1}</th>`).join('')}<th>R</th><th>H</th></tr></thead><tbody>${[0,1].map(t=>`<tr><th style="--c:${T[t].c1}">${E(T[t].ab)}</th>${Array.from({length:n},(_,i)=>`<td>${g.line[t][i]??''}</td>`).join('')}<td><b>${g.score[t]}</b></td><td>${g.hits[t]}</td></tr>`).join('')}</tbody></table></div>`};
 const change=()=>{phase='card';mem={};steal=0;paintBug();bar.classList.remove('show');opt.classList.remove('show');ring.visible=false;S.tip('');if(cfg.save&&!demo)cfg.save(JSON.parse(JSON.stringify({...g,mem:null})));
  if(NET){if(g.inn>g.len+1){finish();return}say(batting()?'YOU ARE UP TO BAT':'YOU TAKE THE MOUND','gold',`${g.half?'Bottom':'Top'} of the ${ORD(g.inn)}`);S.after(()=>S.alive&&phase==='card'&&ready(),window.__bfs3dAuto?300:2200);return}
  if(window.__bfs3dAuto){ready();return}const mine=batting(),will=mineNow();const d=card(`<small>${g.half?'Bottom':'Top'} of the ${ORD(g.inn)}</small><h3>${mine?'You are up to bat':'You take the field'}</h3>${lineHtml()}<p>${mine?`Due up: ${[0,1,2].map(k=>E(T[g.half].hit[(g.up[g.half]+k)%9].n)).join(', ')}`:`On the mound: ${E(who(1-g.half,'P').n)}, ${g.pc[1-g.half]} pitches`}</p><div class="bbbt">${will?'<button type="button" class="a3go">Play it</button>':''}<button type="button" class="bbsk">${will?'Skip this half':'Watch the result'}</button></div>`);
  const go=d.querySelector('.a3go'),sk=d.querySelector('.bbsk');if(go)go.onclick=e=>{e.stopPropagation();d.remove();ready()};sk.onclick=e=>{e.stopPropagation();d.remove();skipHalf(true)}};
 // plays out the rest of this half between the two teams as they are, pitch by pitch, with the same rules
 const skipHalf=()=>{if(skipping||g.over||phase==='card'&&S.ui.querySelector('.bbcard'))return;if(phase==='play'){endPlay();if(g.over){finish();return}if(g.outs>=3){nextStep();return}}skipping=true;after=null;pw.hide();const h=g.half,s0=g.score[h];g.mem=null;
  const bt={...T[h]},fl={...T[1-h]};if(h!==U)bt.hit=bt.hit.map(x=>({...x,con:clamp(x.con+lerp(-14,8,D),5,99)}));if(g.outs<3)B.simHalf(g,bt,fl);else B.endHalf(g);skipping=false;const r=g.score[h]-s0;say(r?`${r} RUN${r>1?'S':''} IN`:'NO RUNS',h===U?(r?'gold':'bad'):(r?'bad':'gold'),`${T[h].n}`);if(g.over)finish();else change(h)};
 // ---- every frame
 S.focus=()=>phase==='play'?0:batting()?Math.abs(camera.position.z)+24:Math.abs(camera.position.z)+6;
 S.onFrame=(dt,t)=>{const d2=phase==='play'?dt*fast:dt;
  if(phase==='aim'){const a=S.axis();if(a.x||a.y){aimT.x=clamp(aimT.x-a.x*dt*.8,-.5,.5);aimT.y=clamp(aimT.y+a.y*dt*.8,.25,1.35)}ring.position.set(aimT.x,aimT.y,.22);
   if(window.__bfs3dAuto&&t-waitT>.4){const b=g.half,w=B.cpuPitch(who(1-b,'P'),T[b].hit[g.up[b]],g,mem,D);typ=w.type;aimT={x:w.x,y:w.y};bar.classList.remove('show');throwNow(typ,w.x,w.y)}}
  if(batting()&&(phase==='wait'||phase==='pitch')&&!sw){const a=S.axis();if(a.x||a.y){ring.visible=true;ring.position.set(clamp(ring.position.x+a.x*dt*.95,-.6,.6),clamp(ring.position.y+a.y*dt*.95,.25,1.4),.01)}}
  if(batting()&&(phase==='wait'||phase==='pitch')&&(squared||HT.bu>0)&&!(sw&&sw.done)){HT.square(squared?1:0,dt,ring.position.y-.02);if(squared){ring.visible=true;if(!NET)for(const p of ['1B','3B']){const f=FL[p],q=B.spots({bunt:1})[p],o=f.a.obj.position,dx=q[0]-o.x,dz=q[1]-o.z,d=Math.hypot(dx,dz);if(d>.3){const s=Math.min(d,4.6*dt);o.x+=dx/d*s;o.z+=dz/d*s;if(!f.in_){f.in_=1;setPose(f.a,{},0)}runs(f.a,4.6);f.a.update(dt*.75)}else if(f.in_===1){f.in_=2;f.a.moveOut(.15);f.a.play('idle',.15);setPose(f.a,P2.ready,1)}}}
   if(squared&&!sw&&pt&&phase==='pitch'&&pt.t>=pt.T-.01){const p=toScreen(S.touch&&!S.joy.used?ballAt_():ring.position),sc=toScreen(ballAt(pt.T));sw={t:.2,at:pt.T,dx:(p.x-sc.x)/(sc.h*.16)*.7,dy:(p.y-sc.y)/(sc.h*.1)*.62,b0:HT.bt,m:'bunt',bunt:1}}}
  if(phase==='aim'&&csteal&&RN[csteal]&&RN[csteal].obj.visible){// he is creeping off the bag
   const k=csteal,a=RN[k],A=BASE[k],N=BASE[(k+1)%4],w=clamp((t-waitT-.8)/1.6,0,1),u=lerp(.125,.205,w*w*(3-2*w));lead=u;a.obj.position.set(lerp(A[0],N[0],u),0,lerp(A[1],N[1],u));if(w>0&&w<1){if(!a.ck){a.ck=1}a.gait&&a.gait('jog',1.1,{fade:.2});a.update(dt)}else if(a.ck){a.ck=0;a.moveOut&&a.moveOut(.2);setPose(a,P2.lead,1)}}
  if(NET)netTick();else if(phase==='wait'&&t-waitT>PW()+hold&&!after)cpuThrow();
  if(phase==='wait'&&!sw&&!window.__bfs3dAuto){const u=clamp((t-waitT-.35)/1.1,0,1);HT.bt=SET+Math.sin(u*Math.PI)*.24;HT.put()}   // he times one up while the pitcher gets the sign
  if(phase==='pitch'&&batting()&&pt&&!sw&&LV<=2&&pt.t>-.1){const l=pt.T-SWING-pt.t,k=clamp(l/.55,0,1);cue.visible=ring.visible&&l>-.12;cue.position.copy(ring.position);cue.scale.setScalar(1+k*2.4);cue.material.opacity=.85*(1-k*.75);cue.material.color.set(Math.abs(l)<.05?'#4ade80':'#f8fafc')}else cue.visible=false;
  if(phase!=='play'){if(sw&&!sw.wait){sw.t+=dt;HT.bt=sw.t<SWING?lerp(sw.b0,0,sw.t/SWING):Math.min(.72,HT.bt+dt)}else if(phase==='pitch'&&pt)HT.bt=clamp(pt.t-pt.T,SET,LOAD);else if(HT.bt!==SET&&!(phase==='pitch'&&pt)){batter.snap(.55);HT.bt=SET}HT.put()}
  if(pt&&!stl&&(phase==='pitch'||phase==='res'&&pt.got)&&!pt.foul&&FL.C.a.obj.visible){const a=FL.C.a,cz=a.obj.position.z-.60;if(pt.tc==null){let q=pt.T;while(q<pt.T+.3&&ballAt(q).z<cz)q+=.0015;pt.tc=q;pt.in_=ballAt(q)}
    const w=clamp((pt.t-pt.T*.25)/(pt.T*.55),0,1);a.rate=20;mittAt(a,pt.in_,P2.squat,phase==='res'?1-clamp((t-waitT-.1)/.5,0,1):w*w*(3-2*w));if(phase==='pitch'&&pt.t>=pt.tc&&!pt.got&&(!sw||sw.done)&&!hitF){pt.got=1;SND.thud()}}
  if(phase==='pitch'&&pt){pt.t+=dt;if(pitcher.mv)pitcher.mv.t=Math.max(0,pitcher.mv.m.key/pitcher.mv.m.fps+beatAt(pitcher.st,pt.t+REL));
   if(pt.t<0){ball.visible=pt.t>-.62;const L=pitcher.st&&pitcher.st.left;inHand(pitcher,L,ball.position);if(pt.t>-.10)ball.position.lerp(pitcher.bones[L?'LeftHandMiddle1':'RightHandMiddle1'].getWorldPosition(V(0,0,0)),(pt.t+.10)/.10)}
   else{if(!pt.thrown){pt.thrown=true;ball.visible=true;SND.tone(160,.06,.15);if(!batting()){spot.position.set(pt.x,pt.y,.22)}}
    if(!pt.got){ball.position.copy(ballAt(Math.min(pt.t,FL.C.a.obj.visible&&pt.tc!=null?Math.max(pt.tc,pt.T+.02):pt.T+.12)));ball.rotation.x+=dt*40}
    if(!batting()&&!pt.f&&NET){pt.f=1;if(pt.o.swing)sw={t:0,at:pt.T+pt.o.s.e,cpu:1,b0:0,wait:1}}
    if(!batting()&&!pt.f){pt.f=1;const b=g.half,h=T[b].hit[g.up[b]],a=lvlAdj();const o=B.face(g,who(1-b,'P'),Object.assign({},pt.p,{x:pt.x,y:pt.y}),{...h,con:clamp(h.con+a,5,99),pow:clamp(h.pow+a*.5,5,99)},{},mem);pt.o=o;if(o.swing||window.__bfs3dHit){const e=o.s?o.s.e:0;sw={t:0,at:pt.T+clamp(e,-.09,.09),cpu:1,b0:0,wait:1}}}
    if(batting()&&window.__bfs3dAuto&&!pt.f){pt.f=1;const b=g.half,h=T[b].hit[g.up[b]];pt.o=B.face(g,who(1-b,'P'),Object.assign({},pt.p,{x:pt.x,y:pt.y}),h,{},mem);if(window.__bfs3dHit)sw={t:0,at:pt.T,b0:HT.bt,cpu:1,wait:1};else if(pt.o.swing)sw={t:0,at:pt.T+clamp(pt.o.s.e,-.09,.09),b0:0,cpu:1,wait:1}}
    if(sw&&sw.cpu&&sw.wait){sw.t=0;if(pt.t>=sw.at-SWING){sw.wait=0;sw.b0=HT.bt=LOAD;HT.swinging=true;HT.aim(ballAt(pt.T));SND.swish()}else HT.bt=clamp(pt.t-pt.T,SET,LOAD)}
    if(sw&&!sw.done&&!sw.wait&&pt.t>=sw.at){sw.done=true;const b=g.half,h=T[b].hit[g.up[b]];let c;
     /* test hook */if(window.__bfs3dHit)c=window.__bfs3dHit;else if(sw.cpu)c=NET&&!batting()?pt.o.hit||pt.o.tip||null:lefty(pt.o.hit||pt.o.tip||null);else{const e=sw.at-pt.T;{const X=S.axis().x;c=sw.bunt?B.contact(0,sw.dx,sw.dy,h,'bunt',{dir:Math.abs(X)>.3?X:null}):lefty(B.contact(e,HT.st.left?-sw.dx:sw.dx,sw.dy,h,sw.m,1-D))}const ms=Math.round(Math.abs(e)*1000),tq=Math.abs(e)<.022?'PERFECT TIMING':Math.abs(e)<.055?'ON TIME':e<0?'EARLY':'LATE';
      S.read([['Timing',Math.abs(e)<.022?'Perfect':`${ms} ms ${e<0?'early':'late'}`,Math.abs(e)<.055?'good':c?'ok':'bad'],['Contact',!c?'Missed':c.foul?'Fouled':c.sq>.86?'Barreled':c.sq>.55?'Solid':'Weak',!c?'bad':c.foul||c.sq<=.55?'ok':'good'],['Pitch',`${PITCH[pt.type].n}${pt.inZ?'':', a ball'}`],...(c&&!c.foul?[['Exit velocity',`${Math.round(c.ev)} mph`,c.ev>=100?'good':''],['Launch angle',`${Math.round(c.la)}°`,c.la>=8&&c.la<=32?'good':'']]:[])],{title:'Swing',bar:e/.13,ms:3800});
      if(sw.bunt)S.grade(!c?'MISSED IT':c.foul?'FOULED OFF':c.la>18?'POPPED IT':'LAID IT DOWN',!c||c.foul?'bad':c.la>18?'ok':'perfect',c&&!c.foul?`${Math.round(c.ev)} mph off the bat`:'Put the bat where the ball is going');else S.grade(!c?(Math.hypot(sw.dx,sw.dy)>.8?(sw.dy>0?'UNDER IT':'OVER IT'):e<0?'WAY EARLY':'WAY LATE'):c.foul?'JUST A PIECE':c.sq>.86?'BARRELED!':tq,!c?'bad':c.foul?'ok':c.sq>.86?'perfect':c.sq>.55?'good':'ok',c&&!c.foul?`${c.ev} mph off the bat · ${c.la}°`:`${e<0?'Early':'Late'} by ${ms} ms${pt.inZ?'':' · out of the zone'}`);mem.v=pt.p.v;mem.run=mem.type===pt.type?(mem.run||1)+1:1;mem.type=pt.type}
     if(c)c={...c,ev:+c.ev.toFixed(1),la:Math.round(c.la),phi:+c.phi.toFixed(1),sq:+(c.sq||0).toFixed(3)};tellHit(!c?'s':c.foul?'f':c.bunt?'b':'h',c,sw.at-pt.T);
     if(c&&!c.foul){beginPlay(c);if(!batting())f_cut=false}else if(c&&c.foul){SND.crack();const F=B.flight(c.ev,c.la,c.phi,[pt.x,pt.y,0]);pt.foul={F,t:0}}
     sw.c=c}}
   if(pt&&phase==='pitch'){if(pt.foul){pt.foul.t+=dt;const q=B.ballAt(pt.foul.F,pt.foul.t);ball.position.set(q[0],q[1],q[2]);if(pt.foul.t>.75)outcome(sw&&sw.bunt&&g.s===2?'strike':'foul')   /* a foul bunt with two strikes is the third */}
    else if(pt.t>pt.T+.12&&(!sw||sw.done)){ball.visible=!!pt.got;spot.position.set(pt.x,pt.y,batting()?.01:.22);spot.visible=true;if(!pt.got)SND.thud();const wh=sw?'strike':pt.inZ?'strike':'ball';if(!sw)tellHit('t');if(!sw&&batting()){mem.run=mem.type===pt.type?(mem.run||1)+1:1;mem.type=pt.type;mem.v=pt.p.v}outcome(wh,!sw)}}}
  if(phase==='play'){if(pitcher.mv&&ptm<.6&&!FL.P.moved){pitcher.mv.t+=dt}onPlay(dt)}
  else if(phase==='res'&&pitcher.mv)pitcher.mv.t+=dt;
  if(phase==='res'&&t-waitT>PR()&&!after){spot.visible=false;nextStep()}if(after)after();if(pt&&pt.got&&(phase==='pitch'||phase==='res')&&!after&&FL.C.a.obj.visible){FL.C.a.obj.updateMatrixWorld(true);ball.position.copy(pocket(FL.C.a))}
  let i=0;if(phase!=='play'){const h=pitcher.bones.Hips.getWorldPosition(V(0,0,0)),gone=pt&&pt.t>=0||phase==='res'&&pitcher.mv;pitcher.obj.position.y=lerp(pitcher.obj.position.y,gone?moundH(h.x,h.z+.12):.25,Math.min(1,dt*(gone?9:30)))}pitcher.update(d2);if(batter.obj.visible){if(!batter.sl_)batter.update(d2);HT.hold(d2)}fr++;if(ump.obj.visible&&fr%3===0)ump.update(dt*3);for(const p in FL){if(p==='P')continue;const f=FL[p];if(!f.a.obj.visible)continue;lowDive(f.a,d2);if(phase==='play'||stl||p==='C'&&pt&&(phase==='pitch'&&pt.t>-.2||phase==='res'))f.a.update(d2);else if((fr+i++)%4===0)f.a.update(dt*4)}for(const k of [1,2,3])if(RN[k].obj.visible){lowDive(RN[k],d2);if(!RN[k].sl_)RN[k].update(d2)}seen();fans.update(t,dt)};
 let fr=0;const seen=()=>{const d=camera.position.distanceTo(ball.position),px=2*BR/d/(2*Math.tan(camera.fov*Math.PI/360))*(S.ui.clientHeight||700),w=phase==='play'?6:8,s=held||pt&&pt.got?1:clamp(w/Math.max(.1,px),1,phase==='play'?3.2:1.8);ball.scale.setScalar(lerp(ball.scale.x,s,.3))};
 const finish=gone=>{if(phase==='done')return;phase='done';S.clock(0);if(NET){const a=g.score[U],b=g.score[1-U],w=gone||a>b;if(w){SND.horn();SND.cheer(1.4)}if(!gone)say(w?'YOU WIN!':a===b?'ALL SQUARE':'FINAL',w?'gold':'bad',`${T[0].n} ${g.score[0]}, ${T[1].n} ${g.score[1]}`);paintBug();S.after(()=>{S.stop();ON.finish(a,`${w?'Won':a===b?'Tied':'Lost'} ${a}-${b}${gone?', they left':''}. ${g.hits[U]} hit${g.hits[U]===1?'':'s'}.`)},2400);return}paintBug();opt.classList.remove('show');bar.classList.remove('show');const won=g.score[U]>g.score[1-U];if(won){SND.horn();SND.cheer(1.4);S.confetti(V(0,3,-10),160)}say(won?(g.walkoff?'WALK-OFF WIN!':'YOU WIN!'):'FINAL',won?'gold':'bad',`${T[0].n} ${g.score[0]}, ${T[1].n} ${g.score[1]}`);
  S.after(()=>{S.stop();done({w:won?1:-1,t:won?'You won':'You lost',sc:`${g.score[U]}-${g.score[1-U]}`,ot:g.inn>g.len?`In ${g.inn} innings`:'',rec:demo?'':S.record('bb',LV,won?1:-1),sp:'baseball'},`${g.hits[U]} hit${g.hits[U]===1?'':'s'} to their ${g.hits[1-U]}.`,g)},2200)};
 const how=[S.touch?'At bat: tap where the ball crosses the plate, right as it gets there. Let balls go: four of them is a walk.':'At bat: the bat goes where your mouse is. Click as the ball reaches the plate. Let balls go: four of them is a walk.','On the mound: pick a pitch, drag the target, hold PITCH and let go in the green. Mix speeds: a hitter who has just seen it will crush it.','Your fielders and runners play it out by real rules and real speeds, and you can step in. With the bat: flick up to send a runner for one more base, down to hold him, sideways as he slides to hook round the tag. In the field: flick to the base you want the throw to go to (right is first, up second, left third, down home), and press the button as a ball reaches a man to make him dive.','Hold BUNT to square round and put the bat on it. Started a swing at a bad one? Flick at once and he checks it. A runner who keeps creeping off the bag is going to steal: throw over and catch him leaning. You get two, and the third has to get him.'],keys=[['Mouse','aim the bat, click to swing'],['Space','swing, or hold to pitch'],['Shift','power swing'],['← → ↑ ↓','aim the bat or the pitch'],['1 2 3 4','pick a pitch'],['E','swing type'],['F','hold: bunt'],['I J K L','send, hold, slide, throw, pick off, check a swing']];
 S.crew={pitcher,batter,HT,onMound,FL,RN};S.redo=(k=0)=>{lastUp='';after=null;ready();csteal=k};S.state=()=>({phase,g,res,pt,sw,ptm,live,lead,ring:ring.position,cross:()=>ballAt(pt.T)});uniforms();batUp();setField();setCam();paintBug();
 if(NET||cfg.level&&!cfg.first){LV=cfg.level}else LV=await S.intro({id:'bb',sport:'Baseball',title:demo?'BFS Baseball':`${T[0].n} at ${T[1].n}`,how,keys,note:`${g.len} innings, played by the real rules.`,ramp:['Pitches come at 60% of game speed, you get your widest swing window, and rival hitters are at their weakest.','70% of game speed, and their pitcher throws everything he has instead of leaning on two pitches.','80% of game speed, a tighter swing window, and rival hitters close to their real ratings.','90% of game speed. Rival hitters play to their ratings and the green on the mound is small.','Full game speed, the smallest windows, and rival hitters a little better than their ratings.']});D=lvD(LV);
 if(NET||!demo&&!cfg.g&&!window.__bfs3dAuto){change(1)}else ready();
 return {stop:()=>S.stop()}}
