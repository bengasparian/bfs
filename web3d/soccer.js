// BFS Soccer, five a side, the 3D side: the rules, the running, the ball and both teams' brains are in pitch.js. You run with the stick:
// SHOOT, PASS and SKILL with the ball, TACKLE, SWITCH and SLIDE without it. On a wide screen the camera is up in the main stand, the way
// soccer is on television; on an upright phone it is behind your own goal.
import {clock as fixed} from './clock.js';
import {THREE,stage,setPose,crowd,seatMat,turfMat,hour,sky,daylight,glare,soccerBall,netTexture,canvasTex,noise,SND,clamp,lerp,ease,rand,myMan,clubMan} from './core.js';
import {UPS} from './me.js';
import {choose} from './modes.js';
import * as R from './pitch.js';
import {fiveOf,last} from './squad.js';
import {steady} from './hands.js';
import {handTo,footTo,readNow,clearOf} from './contact.js';
const {PW,PL,GW,GH,BOX,BXW,SPOT,BR,ND}=R,V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),H=Math.hypot,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const clock=s=>`${Math.floor(Math.max(0,s)/60)}:${String(Math.floor(Math.max(0,s)%60)).padStart(2,'0')}`;
const HOW=['Run with the stick. The ball is pushed ahead of your feet, not glued to them: the faster you go, the further it runs.','PASS: tap for a ball along the ground to the man you point at, hold for one over the top.','SHOOT: hold for power and let go in the green, pointing at the corner you want. Too soft and he picks it up, too hard and it goes over. Get square and get some room first.','SHOOT as a pass is on its way to you hits it first time. A cross you head.','SKILL cuts you past a man who is coming at you. Use it before he gets there.','Without the ball stay between your man and your goal. TACKLE when the ball leaves his foot, and SLIDE only when you will get the ball first: a trip is a free kick, and in the box a penalty.'],
 K=[['← → ↑ ↓','run'],['Space','shoot, or tackle'],['Shift','pass, or change man'],['E','skill, or slide']],PAD='Left thumb runs. The three buttons change with what you can do.';
const MENU={id:'pk',sport:'Soccer',title:'BFS Soccer',club:1,d:'Five a side against the computer: two halves, corners, free kicks and penalties, no offside.',how:HOW,keys:K,touch:PAD,up:UPS.pk,
 season:{d:'Your club, your squad: seven or fourteen games, then the playoffs, the draft and the market. Three points for a win, one for a draw.',how:HOW,keys:K,touch:PAD}};
// the whole pitch, painted: mown stripes, the lines, wear in front of the goals
const TW=44,TL=62;
function pitch(){return canvasTex(1792,2528,(c,w,h)=>{const s=w/TW,X=m=>(m+TW/2)*s,Z=m=>(m+TL/2)*s;
 for(let i=0;i<22;i++){c.fillStyle=i%2?'#3e6a2b':'#4a7933';c.fillRect(0,i*h/22,w,h/22+1)}noise(c,w,h,.08,120000,'10,40,10');noise(c,w,h,.05,40000,'180,230,150');
 for(const e of [-1,1]){const g=c.createRadialGradient(X(0),Z(e*(PL-1)),0,X(0),Z(e*(PL-1)),3.4*s);g.addColorStop(0,'rgba(122,98,58,.42)');g.addColorStop(1,'rgba(122,98,58,0)');c.fillStyle=g;c.fillRect(X(-4),Z(e*(PL-1))-4*s,8*s,8*s)}
 c.strokeStyle='rgba(255,255,255,.86)';c.lineWidth=s*.10;c.strokeRect(X(-PW),Z(-PL),2*PW*s,2*PL*s);c.beginPath();c.moveTo(X(-PW),Z(0));c.lineTo(X(PW),Z(0));c.stroke();c.beginPath();c.arc(X(0),Z(0),4*s,0,7);c.stroke();
 const dot=(x,z)=>{c.fillStyle='rgba(255,255,255,.9)';c.beginPath();c.arc(X(x),Z(z),s*.12,0,7);c.fill()};dot(0,0);
 for(const e of [-1,1]){c.strokeRect(X(-BXW),e<0?Z(-PL):Z(PL-BOX),2*BXW*s,BOX*s);dot(0,e*(PL-SPOT));c.beginPath();c.arc(X(0),Z(e*(PL-SPOT)),3*s,e<0?.17:Math.PI+.17,e<0?Math.PI-.17:-.17);c.stroke();for(const x of [-1,1]){c.beginPath();const a=x<0?(e<0?0:-Math.PI/2):(e<0?Math.PI/2:Math.PI);c.arc(X(x*PW),Z(e*PL),.8*s,a,a+Math.PI/2);c.stroke()}}},{})}
export async function start(el,done,hud,cfg){
 const DAY=hour(),S=await stage(el,{game:'soccer',lens:{fall:.45,grade:[.99,1.01,1]},bg:'#050a18',bloom:.3,exposure:.98,fov:30,hfov:34,envI:.55,env:'night',ground:'#2c4a22',...DAY.st});const {scene,camera}=S;scene.fog=new THREE.Fog('#050a18',55,150);sky(scene,DAY,{haze:'#1a2743'});
 const field=new THREE.Mesh(new THREE.PlaneGeometry(TW,TL),turfMat(pitch()));field.rotation.x=-Math.PI/2;field.receiveShadow=true;scene.add(field);
 const apron=new THREE.Mesh(new THREE.PlaneGeometry(220,220),new THREE.MeshStandardMaterial({color:'#2c4a22',roughness:1}));apron.rotation.x=-Math.PI/2;apron.position.y=-.03;scene.add(apron);
 const hemi=new THREE.HemisphereLight('#a5c8ff','#173312',.5);scene.add(hemi);
 const key=new THREE.DirectionalLight('#fff8e6',2.5);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-17,right:17,top:17,bottom:-17,near:1,far:70});key.shadow.bias=-.0004;scene.add(key,key.target);
 const fill=new THREE.DirectionalLight('#c7d7ff',.8);fill.position.set(16,18,-6);scene.add(fill);daylight(DAY,key,hemi,fill);
 // the stands: the far side and the far end always, and the two the camera can stand in only when it does not
 const lampM=new THREE.MeshBasicMaterial({color:DAY.lamp||'#fffdf2'}),steel=new THREE.MeshStandardMaterial({color:'#374151',metalness:.7,roughness:.4}),concrete=new THREE.MeshStandardMaterial({color:'#111827',roughness:.8}),tierL=seatMat(62,'#1c3a78',H.lit),tierW=seatMat(46,'#1c3a78',H.lit),roofM=new THREE.MeshStandardMaterial({color:'#0b1020',roughness:.7,metalness:.4});
 const SX=PW+5.2,SZ=PL+6.2,FANS=[],side=(G_,ax,e,n)=>{const rows=[],L=ax==='x'?62:46;for(let r=0;r<n;r++){const y=1.9+r*.92,d=(ax==='x'?SX:SZ)+r*1.15,b=new THREE.Mesh(new THREE.BoxGeometry(L,.92,1.15),ax==='x'?tierL:tierW);if(ax==='x'){b.rotation.y=-e*Math.PI/2;b.position.set(e*d,y-.46,0)}else{if(e>0)b.rotation.y=Math.PI;b.position.set(0,y-.46,e*d)}G_.add(b);rows.push(ax==='x'?{n:108,face:-e*Math.PI/2,at:t=>V(e*d,y,lerp(-29,29,t))}:{n:80,face:e>0?Math.PI:0,at:t=>V(lerp(-21,21,t),y,e*d)})}
  const w=new THREE.Mesh(new THREE.BoxGeometry(ax==='x'?.3:46,1.5,ax==='x'?62:.3),concrete);w.position.set(ax==='x'?e*(SX-.75):0,.75,ax==='x'?0:e*(SZ-.75));G_.add(w);const top=2+n*.92+5.2,dep=n*1.15+3,rf=new THREE.Mesh(new THREE.BoxGeometry(ax==='x'?dep:50,.5,ax==='x'?66:dep),roofM);rf.position.set(ax==='x'?e*(SX+dep/2-1):0,top,ax==='x'?0:e*(SZ+dep/2-1));G_.add(rf);
  for(let i=-8;i<=8;i++){const l=new THREE.Mesh(new THREE.BoxGeometry(ax==='x'?.4:1.5,.2,ax==='x'?1.5:.4),lampM);l.position.set(ax==='x'?e*(SX-.6):i*2.7,top-.5,ax==='x'?i*3.5:e*(SZ-.6));G_.add(l)}return rows};
 const PAL=['#1d4ed8','#f8fafc','#dc2626','#1d4ed8','#facc15','#111827','#1d4ed8','#ef4444'],base=new THREE.Group(),near=new THREE.Group(),end_=new THREE.Group();scene.add(base,near,end_);
 FANS.push(crowd(base,[...side(base,'x',-1,13),...side(base,'z',-1,13)],{dim:DAY.fans||.19,pal:PAL}),crowd(near,side(near,'x',1,10),{dim:DAY.fans||.19,pal:PAL}),crowd(end_,side(end_,'z',1,10),{dim:DAY.fans||.19,pal:PAL}));const fans={cheer:x=>FANS.forEach(f=>f.cheer(x)),update:(t,dt)=>FANS.forEach(f=>f.update(t,dt))};
 for(const [x,z] of [[-25,-34],[25,-34],[-25,34],[25,34]]){const m=new THREE.Mesh(new THREE.CylinderGeometry(.3,.45,30,8),steel);m.position.set(x,15,z);const p=new THREE.Mesh(new THREE.BoxGeometry(5,2.8,.4),lampM);p.position.set(x,30.5,z);p.lookAt(0,0,0);const G_=x>0?near:base;G_.add(m,p);if((x<0||z<0)&&DAY.k!=='day')glare(scene,V(x*.98,30.5,z*.98),18,.45)}
 const ledT=canvasTex(2048,64,(c,w,h)=>{c.fillStyle='#030712';c.fillRect(0,0,w,h);c.fillStyle='#e8edf5';c.font='italic 900 46px "Barlow Condensed",Impact,sans-serif';c.textBaseline='middle';c.fillText('BFS SOCCER   ·   FIVE A SIDE   ·   BFS SOCCER   ·   FIVE A SIDE   ·',0,h/2+2)});ledT.wrapS=THREE.RepeatWrapping;
 const led=(L,x,z,ry,G_)=>{const t=ledT.clone();t.repeat.set(L/30,1);t.needsUpdate=true;const m=new THREE.Mesh(new THREE.BoxGeometry(L,.8,.12),new THREE.MeshBasicMaterial({map:t,color:'#b9c0cc'}));m.position.set(x,.4,z);m.rotation.y=ry;G_.add(m);return t},LED=[led(2*PL+9.2,-PW-3.6,0,Math.PI/2,base),led(2*PW+7,0,-PL-4.6,0,base),led(2*PL+9.2,PW+3.6,0,-Math.PI/2,near),led(2*PW+7,0,PL+4.6,Math.PI,end_)];
 // two goals: posts, bar, and a net that slopes back and gives where the ball hits it
 const postM=new THREE.MeshStandardMaterial({color:'#f8fafc',roughness:.25,metalness:.1}),rod=(a,b,r=.05)=>{const d=b.clone().sub(a),m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,d.length(),14),postM);m.position.copy(a).addScaledVector(d,.5);m.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());m.castShadow=true;return m},netMat=(x,y)=>new THREE.MeshStandardMaterial({map:netTexture(x,y),alphaTest:.18,transparent:true,side:THREE.DoubleSide,roughness:.8}),yb=GH-.35*ND;
 const NET=[-1,1].map(e=>{const G_=new THREE.Group(),w=GW/2+.05,h=GH+.05;G_.add(rod(V(-w,0,0),V(-w,h,0)),rod(V(w,0,0),V(w,h,0)),rod(V(-w-.05,h,0),V(w+.05,h,0)));for(const x of [-w,w])G_.add(rod(V(x,h,0),V(x,yb,-ND),.018),rod(V(x,yb,-ND),V(x,0,-ND),.018),rod(V(x,.02,0),V(x,.02,-ND),.018));G_.add(rod(V(-w,.02,-ND),V(w,.02,-ND),.018));
  const back=new THREE.Mesh(new THREE.PlaneGeometry(2*w,yb,20,8),netMat(10,4));back.position.set(0,yb/2,-ND);const quad=(P,rx,ry)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P.flat(),3));g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,0,1,1,1],2));g.setIndex([0,1,2,2,1,3]);g.computeVertexNormals();return new THREE.Mesh(g,netMat(rx,ry))};
  G_.add(back,quad([[-w,h,0],[w,h,0],[-w,yb,-ND],[w,yb,-ND]],10,3.5));for(const x of [-w,w])G_.add(quad([[x,0,0],[x,0,-ND],[x,h,0],[x,yb,-ND]],3.4,5));G_.position.z=e*PL;G_.rotation.y=e>0?Math.PI:0;scene.add(G_);return {back,p0:Float32Array.from(back.geometry.attributes.position.array),a:0,x:0,y:0}});
 for(const x of [-1,1])for(const z of [-1,1]){const f=new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,1.5,8),new THREE.MeshStandardMaterial({color:'#fde047',roughness:.5}));f.position.set(x*PW,.75,z*PL);f.castShadow=true;const fl=new THREE.Mesh(new THREE.PlaneGeometry(.34,.24),new THREE.MeshStandardMaterial({color:'#dc2626',side:THREE.DoubleSide,roughness:.8}));fl.position.set(.17,.6,0);f.add(fl);scene.add(f)}
 const ball=soccerBall(BR);scene.add(ball);S.ballIs=[ball,BR];
 const GM=await choose(S,MENU,cfg,c=>{S.stop();start(el,done,hud,c)},done);
 // ---------------------------------------------------------------- the two sides
 const home=GM.game.home,A=GM.mine,B_=GM.opp,T=[{...A,k:home?[A.c1,A.c2]:['#eceff3',A.c1]},{...B_,k:home?['#eceff3',B_.c1]:[B_.c1,B_.c2]}],men=fiveOf(GM.L,GM.opp.i),NM=k=>k===0?'You':men[k<4?'a':'b'][k%4].n,GKC=[['#f97316','#0b0f19'],['#16a34a','#0b0f19']];
 const M=[],GK=[];await Promise.all([0,1].flatMap(t=>[...[0,1,2,3].map(async i=>{const m=men[t?'b':'a'][i],a=await(!t&&!i?myMan('soccer',{c1:T[0].k[0],c2:T[0].k[1]}):clubMan('soccer',{...m.m,no:m.no},...T[t].k,T[t].ab,{}));M[t*4+i]=a;a.k=t*4+i;scene.add(a.obj);a.play('idle')}),(async()=>{const m=men[t?'b':'a'][4],a=await clubMan('keeper',{...m.m,no:m.no},...GKC[t],T[t].ab,{tall:1.07});GK[t]=a;scene.add(a.obj);a.play('idle')})()]));
 const G=R.match({D:GM.D,up:GM.up,rnd:GM.rnd,men,gold:!!GM.game.po}),ST={goals:0,ast:0,shots:0,tkl:0,pas:0};let ended=false,lastS='';
 const chg=S.charge({fill:.78,label:'SHOT'}),_a=V(),_b=V(),_c=V(),_d=V(),wide=()=>camera.aspect>=.9;
 S.tag(()=>G.phase!=='goal'&&!ended?_a.set(M[G.me].obj.position.x,0,M[G.me].obj.position.z):null,{n:()=>`${men.a[G.me].no} ${last(men.a[G.me]).toUpperCase()}`,c:'#38bdf8'});
 S.arc&&S.arc(chg,()=>{const p=M[G.me].obj.position;return [_a.set(p.x,0,p.z),_b.set(p.x,1.95,p.z)]});
 const tick=()=>{const per=G.ot?'EXTRA TIME':G.half===1?'1ST HALF':'2ND HALF',s=`${G.s}|${per}|${Math.ceil(G.clock)}`;if(s===lastS)return;lastS=s;GM.say({x:G.s[0],y:G.s[1]});hud(`${G.s[0]}-${G.s[1]} ${clock(Math.ceil(G.clock))}`);const n=S.ui.clientWidth<1000;S.board({style:'fc',t:[0,1].map(i=>({n:n?T[i].ab:T[i].name,v:G.s[i],c:T[i].c1})),c:[[per,'hi'],[clock(Math.ceil(G.clock)),G.clock<10?'hot clk':'clk']]})};
 // ---------------------------------------------------------------- your hands
 let ax={x:0,y:0},wind=null,held=0;const me=()=>G.P[G.me],mine=()=>G.phase==='live'&&G.ball.by===me(),push=()=>wide()?{x:-ax.y,z:-ax.x}:{x:ax.x,z:-ax.y},taking=()=>R.canTake(G),nearFoe=p=>Math.min(...G.P.filter(q=>q.t!==p.t&&!(q.down>0)).map(q=>H(q.x-p.x,q.z-p.z)));
 const mineNow=()=>mine()||taking(),coming=()=>{const B=G.ball;return G.phase==='live'&&!B.by&&!B.held&&(B.to===me()||!B.to&&H(B.x-me().x,B.z-me().z)<5&&G.last!==1)};
 // how hard is right for where he is standing: the green zone moves with it
 const need=()=>{const p=taking()?G.rs:me(),d=H(p.x,PL+p.z);return clamp(.40+(d-6)*.020,.36,.80)},GRN=()=>.095-.03*Math.min(1,GM.D)+GM.up('plc')*.006,zones=()=>{const n=need(),g=GRN();chg.zones([[0,n-g-.10,'red'],[n-g-.10,n-g,'amber'],[n-g,n+g,'green'],[n+g,n+g+.09,'amber'],[n+g+.09,1.15,'red']])};
 const away=p=>{let b=null,d=9;for(const q of G.P)if(q.t!==p.t&&!(q.down>0)){const l=H(q.x-p.x,q.z-p.z);if(l<d){d=l;b=q}}return b&&p.x<b.x?-1:1};
 const hit=v=>{// where it goes: the corner you point at, by what you gave it and how well set you were
  const p=me(),pen=G.phase==='set'&&G.rs&&G.rs.k==='pen',i=push(),g=G.g[1],n=need(),w=GRN(),e=v-n,sx=Math.abs(i.x)>.28?Math.sign(i.x):g.x>.05?-1:g.x<-.05?1:p.x>0?-1:1,ok=Math.abs(e)<=w,near_=Math.abs(e)<=w+.095,f=nearFoe(p),pr=pen?0:clamp((1.5-f)/1.1,0,1),run=H(p.vx,p.vz),yaw=Math.atan2(sx*1.5-p.x,-PL-p.z),turn=run>2?Math.abs(wrap(Math.atan2(p.vx,p.vz)-yaw)):0,bal=clamp((turn-.9)/1.6,0,1)*clamp(run/6,0,1);
  const miss=(ok?0:e>0?(e-w)*1.6:-(-e-w)*1.2),off=sx*miss+Math.sign(p.vx||sx)*bal*(.75+GM.D*.35)+(pr>.3?away(p)*pr*.42*(.6+GM.D*.5):0)-(ok?0:0),offY=e>w?(e-w)*(near_?3.4:6.5):e<-w?-.2:0;
  const hi=v>=.52&&Math.abs(i.x)>.28,dg=H(p.x,PL+p.z),o={x:sx*(1.50+(ok?.10:0)),y:hi?1.42:.32,pw:clamp(v*.92,.12,1),off,offY,bend:dg>9&&!pen?-sx*3.4:0};ST.shots++;
  const why=pr>.3?'He was all over you':bal>.35?'Off balance: get square first':'';if(ok&&!why)S.grade('SWEET STRIKE','perfect');else if(e>w)S.grade(near_?'A BIT MUCH':'LEANING BACK','bad','Let go in the green');else if(e<-w)S.grade(near_?'A BIT SOFT':'SCUFFED','ok','Hold it longer');else S.grade('HURRIED','ok',why);return {o,yaw,kind:dg>13||v>.7?'laces':dg>8?'curl':'place'}};
 const letFly=()=>{if(!wind)return;wind=null;const v=chg.stop(),p=me();if(taking()){const h=hit(v);G.rs.kind='laces';G.rs.take=()=>R.shoot(G,p,h.o);return}if(!mine())return;const h=hit(v);R.strike(G,p,h.kind,h.yaw,()=>{R.shoot(G,p,h.o)},.15)};
 const give=loft=>{const i=push(),L=H(i.x,i.z);
  if(G.g[0].hold>0){const k=G.g[0],q=R.mateFor(G,{t:0,x:k.x,z:k.z},i.x,i.z);R.keeperPass(G,q,loft||H(q.x-k.x,q.z-k.z)>15?1:0);return}
  const p=me(),q=R.mateFor(G,p,i.x,i.z);if(!q)return;const lead=L>.3&&(q.z-p.z)<-2&&R.space(G,q.x,q.z-3,0)>3?.4:0;if(taking()){G.rs.kind=loft?'laces':'place';G.rs.take=()=>R.pass(G,p,q,loft,lead);return}
  if(mine())R.strike(G,p,loft?'laces':'place',Math.atan2(q.x-p.x,q.z-p.z),()=>{if(R.pass(G,p,q,loft,lead))ST.pas++},.11)};
 S.act={down(){if(ended)return;if(mineNow()&&!(G.phase==='set'&&G.rs.k==='side')){if(!wind){wind={t:0};zones();chg.start()}return}if(G.phase!=='live')return;const p=me(),c=G.ball.by;if(c&&c.t===1){if(R.tackle(G,p))ST.tkl++;return}
   if(coming()){const i=push(),g=G.g[1],sx=Math.abs(i.x)>.28?Math.sign(i.x):g.x>.05?-1:1;const t0=G.t;p.want_={t:G.t+.25,f:hd=>{const f=nearFoe(p),e=(f<1.3?.35:.12)*(1+GM.D*.6),early=clamp((G.t-t0-.10)/.5,0,1);R.shoot(G,p,{x:sx*1.4,y:hd?.6:.5,pw:hd?.16:clamp(need(),.35,.62),off:sx*(early*1.5-.15)*e,offY:hd?0:early*e});ST.shots++;S.grade(hd?'HEADER':'FIRST TIME',early<.35?'perfect':'good',early>.7?'Press as it reaches you':'');M[p.k].quick=hd?0:1}}}},up:letFly};
 S.act2={down(){if(ended)return;if(mineNow()||G.g[0].hold>0){held=.001;return}if(G.phase==='live'){const q=R.nearest(G);if(q)G.me=q.i;SND.tone(620,.03,.04)}},up(){if(held>0&&held<.28){if(wind){wind=null;chg.hide()}give(0)}held=0}};
 S.act3={down(){if(G.phase!=='live'||ended)return;const p=me();if(mine()){const i=push();if(wind){wind=null;chg.hide()}if(R.skill(G,p,i.x,i.z))SND.tone(150,.05,.05)}else if(!G.ball.by||G.ball.by.t===1)R.slide(G,p)}};
 S.keys={KeyE:'act3',KeyK:'act3'};S.pads([{a:'act',label:'SHOOT'},{a:'act2',label:'PASS'},{a:'act3',label:'SKILL'}]);S.stick(true);
 let padS='';const pads=()=>{const s=G.phase==='set'&&G.rs,k=s?(G.rs.t?'x':G.rs.k==='side'?'k':'d'):mine()?'m':G.g[0].hold>0?'g':coming()?'c':'n';if(k===padS)return;padS=k;const m=k==='m'||k==='d'||k==='k'||k==='g';S.pad('act',{label:k==='n'||k==='x'?'TACKLE':'SHOOT',off:k==='k'||k==='g'||k==='x'});S.pad('act2',{label:m?(k==='g'?'THROW':'PASS'):'SWITCH',off:k==='x'});S.pad('act3',{label:k==='m'?'SKILL':'SLIDE',off:k!=='m'&&k!=='n'&&k!=='c'})};
 S.onDown=()=>{if(!S.touch)S.act.down()};S.onUp=()=>{if(!S.touch)S.act.up()};
 // ---------------------------------------------------------------- a player's body
 const LOW={RightUpLeg:[-.24,-1,.40],RightLeg:[-.03,-1,-.42],LeftUpLeg:[.24,-1,.40],LeftLeg:[.03,-1,-.42]},JOCKEY={Spine:[0,1,.30],Head:[0,1,.05],hR:[-.50,1.06,.22],hL:[.50,1.06,.22],eR:[-1,-.5,-.4],eL:[1,-.5,-.4],gR:.2,gL:.2,...LOW},REST={Spine:[0,1,.05],hR:[-.30,.92,.10],hL:[.30,.92,.10],eR:[-1,-.4,-.5],eL:[1,-.4,-.5],gR:.25,gL:.25,RightUpLeg:[-.12,-1,.10],RightLeg:[-.01,-1,-.14],LeftUpLeg:[.12,-1,.10],LeftLeg:[.01,-1,-.14]},
  SLIDE={Spine:[.10,.80,-.60],Head:[0,1,.1],hR:[-.52,.16,-.30],hL:[.50,.72,.10],eR:[-1,.2,-.6],eL:[1,-.4,-.4],gR:.1,gL:.2,RightUpLeg:[-.10,-.16,1],RightLeg:[-.02,-.10,1],LeftUpLeg:[.42,-.10,.85],LeftLeg:[-.62,-.22,-.55],RightFoot:[0,.35,1]},RISE={Spine:[0,1,.55],hR:[-.30,.55,.40],hL:[.34,.62,.40],eR:[-1,-.2,-.4],eL:[1,-.2,-.4],RightUpLeg:[-.14,-.30,.95],RightLeg:[-.02,-1,-.18],LeftUpLeg:[.14,-.95,.10],LeftLeg:[.02,-.30,-1]},
  STAB={Spine:[.04,1,.22],Head:[0,1,.1],hR:[-.52,1.10,.02],hL:[.52,1.12,.26],eR:[-1,-.4,-.5],eL:[1,-.4,-.3],gR:.2,gL:.2,RightUpLeg:[-.10,-.80,.72],RightLeg:[-.02,-.88,.42],LeftUpLeg:[.14,-1,.34],LeftLeg:[.03,-1,-.60]},CHEST={Spine:[0,1,-.26],Head:[0,1,.25],hR:[-.60,1.18,.12],hL:[.60,1.18,.12],eR:[-1,-.4,-.4],eL:[1,-.4,-.4],gR:.1,gL:.1,...LOW},
  UPH={Spine:[0,1,-.14],Head:[0,1,-.1],hR:[-.52,1.34,.20],hL:[.52,1.34,.20],eR:[-1,-.3,-.3],eL:[1,-.3,-.3],gR:.3,gL:.3,RightUpLeg:[-.12,-1,.10],RightLeg:[0,-1,-.62],LeftUpLeg:[.12,-1,.16],LeftLeg:[0,-1,-.50]},NOD={...UPH,Spine:[0,1,.34],Head:[0,.8,.5]},
  WING={hR:[-.80,1.42,-.06],hL:[.80,1.42,-.06],eR:[-.4,-1,-.4],eL:[.4,-1,-.4],gR:.05,gL:.05,Head:[0,1,.1]},FISTS={Spine:[0,1,.02],hR:[-.34,1.95,.14],hL:[.34,1.95,.14],eR:[-1,-.1,-.2],eL:[1,-.1,-.2],gR:.95,gL:.95,...{RightUpLeg:[-.12,-1,.10],RightLeg:[0,-1,-.14],LeftUpLeg:[.12,-1,.10],LeftLeg:[0,-1,-.14]}},SAD={Spine:[0,1,.12],Head:[0,1,.3],hR:[-.26,1.02,.16],hL:[.26,1.02,.16],eR:[-1,-.2,-.5],eL:[1,-.2,-.5],gR:.5,gL:.5,RightUpLeg:[-.14,-1,.06],RightLeg:[0,-1,-.08],LeftUpLeg:[.14,-1,.06],LeftLeg:[0,-1,-.08]};
 const RUNS=['run5','run1','run3','run7'],stop=(a,f=.18)=>{if(a.mv&&!a.mv.out)a.moveOut(f)};
 // where each recorded kick has the foot when it meets the ball, from the middle of his hips
 const KH={};const kickAt=(a,n)=>{const id=n+a.k;if(KH[id])return KH[id];const o=a.obj,p=o.position.clone(),q=o.quaternion.clone();o.position.set(0,0,0);o.rotation.set(0,0,0);o.updateMatrixWorld(true);const t=a.at(n,0,n.endsWith('_m')?'LeftToeBase':'RightToeBase'),h=a.at(n,0,'Hips');o.position.copy(p);o.quaternion.copy(q);return KH[id]={x:t.x-h.x,z:t.z-h.z+.07}};
 // he starts his kick t seconds before the ball goes, with whichever foot it is nearer to
 const kick=(k,kind,t)=>{const a=M[k],p=G.P[k],B=G.ball,s=Math.sin(p.f),c=Math.cos(p.f),lx=(B.x-p.x)*c-(B.z-p.z)*s,L=lx>.06||Math.abs(lx)<=.06&&p.ft<0,n=kind+(L?'_m':'');a.kk={n,t:-t,L,x:0,z:0,off:1};a.move(n,{at:-t,rate:0,hold:true,root:0,fade:Math.min(.12,t*.8)})};
 M.forEach((a,k)=>{a.rate=14;a.yaw=G.P[k].f;a.ox=a.oz=0;a.y=0;a.run=RUNS[(men[k<4?'a':'b'][k%4].no||k)%4];setPose(a,REST,1,true)});
 const lie=(p,a)=>{const q=a.rag.p;p.x=(q[0].x+q[1].x)/2;p.z=(q[0].z+q[1].z)/2};
 const body=(k,dt)=>{const a=M[k],p=G.P[k],B=G.ball,v=H(p.vx,p.vz),t=S.t;a.look=a.rag?null:ball.position;
  // brought down: physics has him until he starts to get up
  if(p.down>0&&p.trip){if(!a.dn){a.dn=1;a.kk=null;a.y=0;const q=V(p.vx,0,p.vz);a.fallDown({vel:q,mass:76,mu:.5,brace:.6,pitch:q.clone().multiplyScalar(.24).clampLength(0,2.2)})}
   if(a.rag){lie(p,a);if(p.down<1.7){a.pose={};a.tw=0;a.up_=a.getUp({rate:2.6/1.62,cut:1.05});a.dn=2}return}a.update(dt);const h=a.bones.Hips.getWorldPosition(_a);p.x=h.x;p.z=h.z;p.f=a.obj.rotation.y;return}
  if(a.dn){a.dn=0;a.settle(.3);a.yaw=a.obj.rotation.y;p.f=a.yaw;p.trip=0}
  const s=Math.sin(p.f),c=Math.cos(p.f),fw=p.vx*s+p.vz*c,lt=p.vx*c-p.vz*s;let y=0,ox=0,oz=0;a.balance=true;
  if(p.down>0){// a slide: down on his hip with the leg out, then up over his knee
   const u=1.35-p.down;a.kk=null;stop(a,.10);a.play('idle',.1);a.balance=false;a.rate=u<.75?18:11;setPose(a,u<.82?SLIDE:RISE,1);if(u<.6)a.dust=1}
  else if(a.kk){const K=a.kk;K.t+=dt*(K.t<0?1:1.1);if(p.kq)K.t=-p.kq.t;if(!a.mv||a.mv.name!==K.n)a.kk=null;else if(K.t<-.02&&!p.kq&&!(p.wind>0)&&G.phase==='live'&&B.by!==p){a.kk=null;stop(a,.18)}else{a.mv.t=a.mv.m.key/a.mv.m.fps+K.t;setPose(a,{},0);
    // his standing foot goes down beside the ball: he is moved the last half step the recording needs
    const h=kickAt(a,K.n);if(K.t<=.02&&(B.by===p||K.t>-.05||G.phase==='set')){const wx=B.x-(p.x+h.x*c+h.z*s),wz=B.z-(p.z-h.x*s+h.z*c),l=H(wx,wz)||1,m=Math.min(l,.42);K.x=wx/l*m;K.z=wz/l*m}
    const w=K.t<0?ease(clamp(1+K.t/.2,0,1)):1-ease(clamp((K.t-.04)/.4,0,1));ox=K.x*w;oz=K.z*w;if(K.t>.34||p.stun>0){a.kk=null;stop(a,.22)}}}
  else if(p.jab>0){stop(a,.08);a.play('idle',.08);a.rate=24;setPose(a,(G.ball.x-p.x)*c-(G.ball.z-p.z)*s>.05?flip(STAB):STAB,1)}
  else if(p.stun>.12){stop(a,.10);a.rate=14;a.stride(v);setPose(a,{Spine:[Math.sin(t*13+k)*.14,1,.42],hR:[-.52,1.12,.18],hL:[.52,1.08,.24],eR:[-1,-.4,-.4],eL:[1,-.4,-.4],gR:.1,gL:.1},1)}
  else if(G.phase==='goal'&&v<1.2&&G.wait<3){stop(a);a.rate=7;const my=G.scorer&&G.scorer.t===p.t;a.play('idle');setPose(a,my?FISTS:SAD,1);if(my){const h=(t*2.1+k*.37)%1;y=h<.55?.22*Math.sin(h/.55*Math.PI):0}}
  else{const air=p.head>0||a.jt>=0||!B.by&&!B.held&&B.y>1.35&&H(B.x+B.vx*.2-p.x,B.z+B.vz*.2-p.z)<.9&&(B.to===p||!B.to);
   if(air){if(!(a.jt>=0))a.jt=0;a.jt+=dt;y=Math.max(0,2.35*a.jt-4.905*a.jt*a.jt);stop(a,.1);a.play('idle',.1);a.rate=20;setPose(a,p.head>.02?NOD:UPH,1);if(a.jt>.48&&!(p.head>0))a.jt=-1}
   else if(p.chest>0){p.chest-=dt;stop(a,.12);a.rate=18;a.play('idle',.12);setPose(a,CHEST,1)}
   else if(steady(a,'go',v>.7?1:0,dt,v>1.4?0:.2)){const joy=G.phase==='goal'&&G.scorer===p;a.rate=11;const w=steady(a,'m',Math.abs(lt)>Math.abs(fw)*1.35?(lt>0?'shuffle_m':'shuffle'):fw<-.3?'back':v>3.4?'run':v>1.7?'jog':'walk',dt,.22);
     if(w==='run'||w==='jog')a.gait(w==='run'?a.run:'jog',v,{max:1.8,fade:.2,...(joy?{skip:'arms'}:{})});else if(w[0]==='s')a.gait(w,Math.max(v,1.2),{max:1.8});else{stop(a);a.stride(v,w==='back')}setPose(a,joy?WING:{},joy?1:0)}
   else{stop(a);a.play('idle',.18);a.rate=9;const d=H(B.x-p.x,B.z-p.z);setPose(a,G.phase==='live'&&d<9&&B.by!==p?JOCKEY:REST,1)}}
  const kx=1-Math.exp(-dt*22);a.ox+=(ox-a.ox)*(a.kk?1:kx);a.oz+=(oz-a.oz)*(a.kk?1:kx);
  a.yaw+=clamp(wrap(p.f-a.yaw),-12*dt,12*dt);a.obj.position.set(p.x+a.ox,y,p.z+a.oz);a.obj.rotation.set(0,a.yaw,0);a.update(dt)};
 const FL=new Map(),flip=P=>{if(FL.has(P))return FL.get(P);const Q={};for(const n in P){const m=n[0]==='h'||n[0]==='e'||n[0]==='g'&&n.length===2?n.slice(0,-1)+(n.endsWith('R')?'L':'R'):n.startsWith('Left')?'Right'+n.slice(4):n.startsWith('Right')?'Left'+n.slice(5):n,v=P[n];Q[m]=Array.isArray(v)?[-v[0],v[1],v[2]]:v}FL.set(P,Q);return Q};
 // ---------------------------------------------------------------- the keepers: set, across the goal in short steps, full stretch, up again
 const SET={Spine:[0,1,.34],Head:[0,1,.06],hR:[-.42,1.0,.38],hL:[.42,1.0,.38],eR:[-1,-.5,-.4],eL:[1,-.5,-.4],upR:[-.25,.2,-1],upL:[.25,.2,-1],gR:.12,gL:.12,RightUpLeg:[-.28,-1,.48],RightLeg:[-.05,-1,-.44],LeftUpLeg:[.28,-1,.48],LeftLeg:[.05,-1,-.44]},HOLD={Spine:[0,1,.10],hR:[-.10,1.10,.29],hL:[.10,1.10,.29],eR:[-1,-.5,-.1],eL:[1,-.5,-.1],upR:[-.8,.1,-.5],upL:[.8,.1,-.5],gR:.15,gL:.15,RightUpLeg:[-.14,-1,.12],RightLeg:[0,-1,-.16],LeftUpLeg:[.14,-1,.12],LeftLeg:[0,-1,-.16]};
 const LIE=['Left','Right'].flatMap(s=>[[s+'Foot',.07],[s+'ToeBase',.03],[s+'Leg',.055],[s+'UpLeg',.085],[s+'Arm',.06],[s+'ForeArm',.045],[s+'Hand',.03]]).concat([['Head',.09]]);
 GK.forEach((a,t)=>{a.k=8+t;a.rate=13;a.yaw=G.g[t].f;a.bal=0;setPose(a,SET,1,true)});
 const keep=(t,dt)=>{const a=GK[t],g=G.g[t],O=a.obj,B=G.ball,c=Math.cos(g.f),s=Math.sin(g.f),v=H(g.vx,g.vz),far=g.dv>.16;a.look=ball.position;a.balance=false;
  if(far&&!a.dive)a.dive={t:0,x0:g.x,z0:g.z,sd:g.ds*(Math.cos(a.yaw)>0?1:-1),f:a.yaw,y:g.dy,w:g.ds};const d=a.dive;
  if(d){// full stretch: he pushes off the near foot, goes out flat with both hands to the ball, lands on his side, slides, gets up
   d.t+=dt;const ph=g.down>0||G.phase!=='live'&&g.dv<.1?1:0;if(ph&&d.l==null)d.l=0;if(d.l!=null)d.l+=dt;const reach=Math.max(g.dv,d.m||0);d.m=reach;const u=ease(clamp(reach/.75,0,1)),fall=d.l!=null?ease(clamp(d.l/.26,0,1)):0,up=d.l!=null?ease(clamp((d.l-.62)/.62,0,1)):0;
   const y=clamp(g.dy,.2,2),a0=lerp(1.40,.80,clamp((y-.3)/1.6,0,1)),an=lerp(lerp(a0*u,1.56,fall),0,up),side=d.sd,out=reach*.95,hy=lerp(lerp(.90,Math.max(.26,y-Math.cos(a0)*1.0),u),.21,fall*fall),gx=d.x0+(g.x-d.x0);
   a.ground=up>.55;a.rate=20;stop(a,.06);a.play('idle',.06);const px=gx+d.w*out*(1-up*.35),k=.97;if(up<=.55){O.position.set(px-d.w*Math.sin(an)*k,lerp(hy-Math.cos(an)*k,0,up),d.z0+Math.cos(d.f)*.12*u)}else{O.position.set(px-d.w*Math.sin(an)*k,0,d.z0)}O.rotation.set(0,d.f,0);O.rotateZ(-side*an);a.sc=1;
   const near_=side>0?['Left','L']:['Right','R'],top=side>0?['Right','R']:['Left','L'],P={Spine:[side*.05,1,.08+.5*up],hR:[-.11,lerp(lerp(1.35,2.0,u),1.05,up),.30-.10*u+.1*up],hL:[.11,lerp(lerp(1.35,2.0,u),1.05,up),.30-.10*u+.1*up],eR:[-1,-.2,.2],eL:[1,-.2,.2],upR:[-.3,.1,-1],upL:[.3,.1,-1],gR:.12,gL:.12};
   P['e'+near_[1]]=[side*lerp(1,.2,fall*(1-up)),lerp(-.2,-.5,fall*(1-up)),lerp(.2,1,fall*(1-up))];P[near_[0]+'UpLeg']=[side*(.10-.12*fall*(1-up)),-1,.10+.25*(1-u)+.9*Math.sin(up*Math.PI)];P[near_[0]+'Leg']=[0,-1,-.12-.3*(1-u)-1.3*Math.sin(up*Math.PI)];P[top[0]+'UpLeg']=[-side*.12,-.8,.30+.4*u*(1-fall)+.9*Math.sin(up*Math.PI)];P[top[0]+'Leg']=[0,-1,-.5*u-.15-1.1*Math.sin(up*Math.PI)];
   if(g.hold>0&&fall>.3){P.hR=[-.10,lerp(1.5,1.1,up),.30];P.hL=[.10,lerp(1.5,1.1,up),.30]}setPose(a,P,1);a.tw=1;a.update(dt);
   // nothing under the grass, however low he goes; and once he is down, whatever part of him is lowest lies on it
   if(up<=.55){a.obj.updateMatrixWorld(true);let lo=9;for(const [n,q] of LIE)if(a.bones[n])lo=Math.min(lo,a.bones[n].getWorldPosition(_a).y-q);if(lo<0||fall>0){O.position.y-=lo<0?lo:lo*fall;a.obj.updateMatrixWorld(true)}}
   if(up>=1||d.t>.5&&g.dv<=0&&d.l==null){a.dive=null;a.ground=true;const q=O.position;a.ox=q.x-g.x;a.oz=q.z-g.z;setPose(a,g.hold>0?HOLD:SET,1)}return}
  a.ox=(a.ox||0)*Math.exp(-dt*4);a.oz=(a.oz||0)*Math.exp(-dt*4);a.ground=true;a.yaw+=clamp(wrap(g.f-a.yaw),-9*dt,9*dt);const lt=g.vx*Math.cos(a.yaw)-g.vz*Math.sin(a.yaw),fw=g.vx*Math.sin(a.yaw)+g.vz*Math.cos(a.yaw);let P=SET,y=0;a.rate=14;
  if(g.go>0){// rolled out along the ground, or thrown over the top
   const u=1-g.go/.4,e=ease(clamp(u/.35,0,1)),kk_=g.out==='kick';P={Spine:[0,1,kk_?.10+.25*e:.75],hR:kk_?[-.24,lerp(1.95,1.5,e),lerp(-.05,.62,e)]:[-.22,lerp(.55,.75,e),lerp(.1,.72,e)],hL:[.42,1.15,.32],eR:[-1,-.1,-.4],eL:[1,-.4,-.3],gR:.1,gL:.2,RightUpLeg:[-.14,-1,-.18],RightLeg:[0,-1,-.45],LeftUpLeg:[.16,-1,.70],LeftLeg:[.02,-1,-.40]};a.rate=22;stop(a,.1)}
  else if(g.hold>0){P=HOLD;if(steady(a,'go',v>.5?1:0,dt))a.stride(v);else a.play('idle');stop(a)}
  else if(v>2.6&&fw>v*.6){P=null;a.gait('jog',v)}
  else if(steady(a,'go',v>.45?1:0,dt,.12)&&Math.abs(lt)>Math.abs(fw)){a.gait(lt>0?'shuffle_m':'shuffle',Math.max(v,1.1),{max:1.7,skip:'arms',fade:.12});P={...SET}}
  else{stop(a,.12);if(v>.6)a.stride(v,fw<0);else a.play('idle');const b=Math.sin(S.t*6.5+t*2),q=clamp(1-H(B.x-g.x,B.z-g.z)/22,0,1);P={...SET,RightUpLeg:[-.28,-1,.46-b*.05*q],LeftUpLeg:[.28,-1,.46+b*.05*q]};
   const h=g.see;if(h&&h.t>g.rt*.7&&Math.abs(h.x-g.x)<.72){const w=ease(clamp((h.t-g.rt*.7)/.16,0,1)),lx=(h.x-g.x)*Math.cos(a.yaw),hy=clamp(h.y,.14,2.25);P={...SET,Spine:[lx*.4,1,.34+clamp((1-hy)/.9,0,1)*.7*w],hR:[lerp(-.42,lx-.11,w),lerp(1,hy,w),.42],hL:[lerp(.42,lx+.11,w),lerp(1,hy,w),.42]};if(hy>1.95)y=.24*Math.sin(w*Math.PI*.6);if(hy<.8){const z=w*(1-hy);P.RightUpLeg=[-.32,-1,.5+z];P.LeftUpLeg=[.32,-1,.5+z];P.RightLeg=[-.05,-1,-.44-z*.9];P.LeftLeg=[.05,-1,-.44-z*.9]}a.rate=22}}
  setPose(a,P||{},P?1:0);O.position.set(g.x+a.ox,y,g.z+a.oz);O.rotation.set(0,a.yaw,0);a.update(dt);
  // the long step of a throw, or a deep crouch, bends both knees: he sinks onto the lower foot rather than hanging above the grass
  const low=P&&y===0;O.updateMatrixWorld(true);let sk=9;for(const [n,q] of LIE)if(/Foot|Toe/.test(n)&&a.bones[n])sk=Math.min(sk,a.bones[n].getWorldPosition(_a).y-q);sk=clamp(sk,0,.3);a.sink=low?sk:Math.min(sk,Math.max(P?0:sk-.1,(a.sink||0)*Math.exp(-dt*14)));if(a.sink>.004){O.position.y-=a.sink;O.updateMatrixWorld(true)}};
 // ---------------------------------------------------------------- what happened, called, seen and heard
 const told={},once=(k,t)=>{if(told[k])return;told[k]=1;S.tip(t);clearTimeout(once.t);once.t=setTimeout(()=>S.alive&&S.tip(''),5200)},at=k=>_c.set(G.P[k].x,2.1,G.P[k].z);
 const NAME={side:'KICK-IN',corner:'CORNER',free:'FREE KICK',pen:'PENALTY!'};
 const said=e=>{const [k,x,y]=e;
  if(k==='strike'){kick(x,y,e[3])}else if(k==='stepup'){kick(x,y,G.rs&&G.rs.k==='pen'?.46:.34)}
  else if(k==='pass'){SND.tone(210,.05,.08);SND.kick();const a=M[x];if(a&&!a.kk)kick(x,'place',.02);G.last=x<4||x===8?0:1}
  else if(k==='shot'){SND.kick();S.haptic(x<4?25:0);fans.cheer(.25);const a=M[x];if(!a.kk&&!(G.P[x].head>0)&&G.ball.y<1.2)kick(x,'laces',.02);if(x<4&&x!==G.me)S.pop('SHOT',at(x),'good');G.last=x<4?0:1}
  else if(k==='clear'){SND.kick();if(!M[x].kk)kick(x,'laces',.02)}else if(k==='got'||k==='chest')SND.tone(140,.05,.07);else if(k==='head')SND.tone(170,.05,.09);else if(k==='bounce')SND.tone(95,.05,clamp(x*.02,.02,.10));
  else if(k==='steal'){G.last=x<4?0:1;if(x<4)fans.cheer(.15);if(wind){wind=null;chg.hide()}}
  else if(k==='tackle'){SND.thud();S.shake(.012);if(x<4){S.pop('WON IT',at(x),'good');S.haptic(30);fans.cheer(.3)}else if(y===G.me)S.pop('TACKLED',at(y),'bad')}else if(k==='missed'){if(x===G.me)S.pop('MISSED HIM',at(x),'bad')}
  else if(k==='slide')SND.tone(240,.18,.04,'sawtooth',90);else if(k==='slidewon'){SND.thud();S.shake(.02);if(x<4){S.pop('GREAT TACKLE',at(x),'good');ST.tkl+=x===G.me?1:0;SND.cheer(.4)}}
  else if(k==='foul'){SND.whistle();S.shake(.03);S.haptic(60);SND.groan();S.call('FOUL',x<4?'bad':'good',x<4?`${NM(x)} got the man`:`${NM(x)} brought him down`)}
  else if(k==='bump'){SND.thud()}else if(k==='skill'&&x<4)fans.cheer(.12);
  else if(k==='save'){SND.thud();const mine_=y===0;S.haptic(30);if(mine_){SND.cheer(.6);fans.cheer(.6);S.call('SAVED!','good',`${men.a[4].n} keeps it out`)}else{SND.groan();S.call('SAVED','bad',`${e[3]} mph`)}}
  else if(k==='post'){SND.post();SND.groan();S.shake(.03);S.call('OFF THE WOODWORK','bad','')}else if(k==='wide'||k==='high'){SND.groan();S.call(k==='wide'?'JUST WIDE':'OVER THE BAR','',G.ball.lk&&G.ball.lk.t===0?(k==='high'?'Let go sooner':''):'')}
  else if(k==='held'){SND.tone(130,.05,.08)}else if(k==='block'){SND.thud()}
  else if(k==='restart'){if(x!=='pen'||1){if(x!=='free')SND.tone(2300,.12,.05);S.call(NAME[x],y===0?'good':'',y===0?(S.touch?'':'Your ball'):'')}wind=null;chg.hide()}
  else if(k==='ready'){if(y===0)once('rs',S.touch?'Point where you want it and PASS, or hold SHOOT':'Point with the arrows, Shift passes, hold Space to shoot')}
  else if(k==='half'){SND.whistle();wind=null;chg.hide();S.call(x>2?'EXTRA TIME':'SECOND HALF','gold',x>2?'Play on until somebody scores':`${G.s[0]}-${G.s[1]}`)}
  else if(k==='goal'){const m=x===0,sc=G.scorer;if(sc&&sc.k===0)ST.goals++;else if(G.ass&&G.ass.k===0)ST.ast++;wind=null;chg.hide();if(m){SND.cheer(1.6);fans.cheer(1.3);S.haptic([40,30,80]);S.confetti(V(0,1.5,-PL+2),150,[T[0].c1,T[0].c2,'#ffffff'])}else{SND.groan();S.haptic(120);fans.cheer(.3)}
   S.call(m?'GOAL!':`${T[1].name.toUpperCase()} SCORE`,m?'good':'bad',G.own?`Own goal, ${NM(G.own.k)}`:sc?`${NM(sc.k)}${G.ass?`, from ${NM(G.ass.k)}`:''}`:'');const n=NET[G.ball.z>0?1:0];n.a=.42;n.x=G.ball.x*(G.ball.z>0?-1:1);n.y=G.ball.y;S.slowmo(.4,.8);cut=0}
  else if(k==='end')finish()};
 const finish=()=>{if(ended)return;ended=true;const [x,y]=G.s,w=x>y,pos=Math.round(100*G.poss[0]/Math.max(1,G.poss[0]+G.poss[1]));SND.whistle();S.stick(false);S.call(w?'YOU WIN':x===y?'ALL SQUARE':'FULL TIME',w?'gold':x===y?'':'bad',`${x}-${y}${G.ot?' after extra time':''}`);if(w){SND.cheer(1.5);fans.cheer(1.4)}const line=`Shots ${G.sh[0]}-${G.sh[1]}, on target ${G.on[0]}-${G.on[1]}. You had the ball ${pos}% of the time.`;S.after(()=>{if(S.alive)GM.finish({x,y,ot:G.ot,st:ST},line)},2100)};
 // ---------------------------------------------------------------- the camera
 const cp=V(26,13,0),cl_=V();let first=1,cut=9,was=null,cAng=null;const cam=dt=>{if(G.phase!=='goal')cAng=null;const B=G.ball,p=me(),w=wide();if(w!==was){was=w;near.visible=!w;end_.visible=w;first=1}cut+=dt;const sc=G.scorer;let k=3,fv=w?26:40;
  if(G.phase==='goal'&&sc&&cut>1.1&&cut<4){// down at pitch level with the man who scored
   const q=M[sc.k].obj.position,sz=q.z>0?-1:1;   // from wherever nobody stands in the way
   const at=a=>[clamp(q.x+Math.sin(a)*6.8,-PW-2,PW+3),q.z+Math.cos(a)*6.8],bad=a=>{const [x,z]=at(a),dx=q.x-x,dz=q.z-z,L=H(dx,dz)||1;let n=Math.max(0,4.5-L)*.6+(Math.abs(z)>PL+1?2:0);for(const m of [...M,...GK]){if(m===M[sc.k])continue;const o=m.obj.position,u=((o.x-x)*dx+(o.z-z)*dz)/L;if(u>-1&&u<L-.5&&Math.abs((o.x-x)*dz-(o.z-z)*dx)/L<.35+u*.06+.45)n+=1}return n};
   const a0=w?Math.atan2(6.6,1.8*sz):Math.atan2(1.5,6.6*sz);if(cAng==null)cAng=a0;if(bad(cAng)>=1){let bst=bad(cAng)-.4;for(const o of [0,.5,-.5,1,-1,1.6,-1.6,2.3,-2.3,3.1]){const s=bad(a0+o)+Math.abs(o)*.08;if(s<bst){bst=s;cAng=a0+o}}}const [ax_,az_]=at(cAng);_a.set(ax_,1.9,az_);_b.set(q.x,1.15,q.z);k=4;fv=36}
  else if(w){const z=clamp(lerp(B.z,p.z,.18)+B.vz*.16,-PL+7.5,PL-7.5),x=lerp(B.x,p.x,.25);_a.set(PW+7.6+x*.20,9.0,z*.94);_b.set(x*.60-.7,0,z);k=2.6}
  else{const z=clamp(lerp(B.z,p.z,.3)+B.vz*.12,-PL+3,PL-3),x=lerp(B.x,p.x,.35)*.72;_a.set(x*.92,10.4,z+14.6);_b.set(x,0,z-2.6)}
  if(first){cp.copy(_a);cl_.copy(_b);first=0}else{cp.lerp(_a,1-Math.exp(-dt*k));cl_.lerp(_b,1-Math.exp(-dt*(k+.8)))}camera.position.copy(cp);camera.lookAt(cl_);S._fov=lerp(S._fov||fv,fv,Math.min(1,dt*3));if(Math.abs(camera.fov-S._fov)>.02&&!S.keep){camera.fov=S._fov;camera.updateProjectionMatrix()}
  key.position.set(cl_.x-8,26,cl_.z+9);key.target.position.set(cl_.x,0,cl_.z)};
 S.focus=()=>camera.position.distanceTo(cl_);
 // ---------------------------------------------------------------- every frame
 const q0=new THREE.Quaternion(),bp=V();let inHands=0;
 const CK=fixed();S.onFrame=(dt,t)=>{ax=S.axis();const auto=window.__bfs3dAuto,i=push(),inp=auto||ended?null:{x:i.x,z:i.z};if(wind&&!mineNow()){wind=null;chg.hide()}if(held>0){held+=dt;if(held>=.28){if(mineNow()||G.g[0].hold>0){if(wind){wind=null;chg.hide()}give(1)}held=0}}
  if(wind){const p=me();p.wind=Math.max(p.wind,.05);p.wa=Math.atan2(-p.x*.6,-PL-p.z)}
  if(!ended||G.phase==='goal')CK.run(dt,h=>R.step(G,h,inp),()=>[...G.P,...G.g,G.ball]);else for(const p of G.P){p.vx*=Math.exp(-dt*3);p.vz*=Math.exp(-dt*3)}
  const ev=G.ev.splice(0);for(const e of ev)said(e);
  CK.show();if(mine())once('o',S.touch?'PASS to the man you point at, hold it for a long one. Hold SHOOT and let go in the green':'Shift passes where you point, hold it for a long one · hold Space to shoot · E beats a man');else if(G.phase==='live'&&G.ball.by&&G.ball.by.t)once('d',S.touch?'Stay goal side. TACKLE when the ball leaves his foot, SWITCH takes the nearest man':'Stay goal side · Space tackles when the ball leaves his foot · Shift changes man');
  for(let k=0;k<8;k++)body(k,dt);keep(0,dt);keep(1,dt);pads();tick();cam(dt);fans.update(t,dt);LED.forEach(l=>{l.offset.x=(t*.03)%1});
  for(const n of NET)if(n.a>.002||n.on){n.on=n.a>.002;n.a*=Math.exp(-dt*3.2);const P=n.back.geometry.attributes.position;for(let k=0;k<P.count;k++){const x=n.p0[k*3],y=n.p0[k*3+1]+yb/2;P.setZ(k,-Math.exp(-((x-n.x)**2+(y-n.y)**2)/.5)*n.a)}P.needsUpdate=true}CK.hide()};
 // the last word, after everybody has been kept out of everybody: the foot that touches the ball reaches it, the ball stays out of legs and
 // turns the way it rolls, and a keeper's hands close on it
 const feet_=(k)=>{const a=M[k],p=G.P[k],B=G.ball;if(a.rag||a.dn||a.kk||p.down>0)return;const jab=p.jab>.02,tc=p.touch>0&&B.by===p;a.tq=lerp(a.tq||0,jab?1:tc?Math.sin(clamp(1-p.touch/.16,0,1)*Math.PI):0,.5);if(a.tq<.04)return;
   const J=readNow(a),l=n=>a.obj.worldToLocal(_a.copy(J.p[n])),L=l('LeftToeBase'),lx=L.x,lz=L.z,Q=l('RightToeBase'),bl=a.obj.worldToLocal(_b.set(ball.position.x,.10,ball.position.z)),sd=jab?(bl.x>.05?'Left':'Right'):lz-Math.abs(lx-bl.x)*.5>Q.z-Math.abs(Q.x-bl.x)*.5?'Left':'Right';if(bl.z<.05||bl.length()>1.15)return;
   const an=J.p[sd+'Foot'];_c.set(ball.position.x-Math.sin(a.yaw)*.26,Math.max(.12,Math.min(an.y,.24)),ball.position.z-Math.cos(a.yaw)*.26);_d.copy(an).lerp(_c,a.tq*(jab?.9:.75));footTo(a,sd,_d,_c.set(Math.sin(a.yaw),0,Math.cos(a.yaw)),a.yaw,0)};
 const apart=S.apart,CR=[...M,...GK];S.apart=dt=>{apart(dt);const B=G.ball;ball.visible=true;for(let k=0;k<8;k++)if(G.P[k].touch>0||G.P[k].jab>0||M[k].tq>.04)feet_(k);
   if(B.held){const g=B.held,a=GK[g.t];a.obj.updateMatrixWorld(true);const l=a.bones.LeftHandMiddle1.getWorldPosition(_a),r=a.bones.RightHandMiddle1.getWorldPosition(_b);bp.addVectors(l,r).multiplyScalar(.5);if(!a.dive){bp.x+=Math.sin(a.yaw)*.05;bp.z+=Math.cos(a.yaw)*.05}inHands=1}else{bp.set(B.x,B.y,B.z);inHands=Math.max(0,inHands-dt*7)}
   if(inHands>0||B.held){ball.position.lerp(bp,1-Math.exp(-dt*(B.held?26:40)))}else ball.position.copy(bp);if(!B.held&&!B.shot&&B.y<1&&H(B.vx,B.vz)<11){clearOf(CR,ball.position,BR);ball.position.y=Math.max(BR,ball.position.y)}
   if(B.held&&!GK[B.held.t].dive){const a=GK[B.held.t],s=Math.sin(a.yaw),c=Math.cos(a.yaw);for(const [sd,q] of [['Left',1],['Right',-1]])handTo(a,sd,_a.set(ball.position.x+c*q*.115,ball.position.y,ball.position.z-s*q*.115),[q*.8,-.6,-.2],.9)}
   const v=H(B.vx,B.vz);if(!B.held&&v>.05){_a.set(B.vz/v,0,-B.vx/v);ball.quaternion.premultiply(q0.setFromAxisAngle(_a,v/BR*dt*(B.y>.2?.35:1)))}};
 S.warm=true;S.state=()=>({phase:ended?'done':G.phase,G,s:G.s,men});S.season=()=>({side:0,sc:G.s,nd:[G.half]});S.crewA=[...M,...GK];
 tick();S.call(`${home?GM.opp.name+' AT '+GM.mine.name:GM.mine.name+' AT '+GM.opp.name}`.toUpperCase(),'gold',`${GM.game.label}. Five a side, two halves`);SND.whistle();
 return {stop:()=>S.stop()}}
