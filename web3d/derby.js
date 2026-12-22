// Home Run Derby (baseball, 3D): ten pitches under the lights. Tap ON the ball as it reaches the plate. When you tap sets your
// timing (early pulls it, late pushes it the other way); where you tap, against the ball, sets the launch (tap under the ball and
// you lift it, over it and you roll it over). Exit velocity, launch angle and distance are worked out the way Statcast reports
// them, and the ball flies with drag and backspin lift fitted to real carry (103 mph at 28 degrees goes about 405 feet).
// Take a ball outside the zone and you get the pitch back. Three homers in a row earns a golden ball worth double.
import {THREE,stage,lvD,player,setPose,crowd,turfMat,glare,nightSky,canvasTex,noise,SND,clamp,lerp,ease,rand} from './core.js';
const FT=.3048,G=9.81,KD=.0056,KL=.0012,BR=.037;
const MOUND=-18.44,ZONE={w:.43,lo:.5,hi:1.07};
// the fence: 330 ft down the lines, 375 in the gaps, 400 to dead centre (phi = spray angle, 0 = centre, -45 = the left-field line)
const fence=phi=>(400-70*Math.pow(Math.min(1,Math.abs(phi)/45),1.3))*FT;
const PITCH=[{n:'Fastball',k:1,brk:[0,0]},{n:'Changeup',k:.84,brk:[0,-1.5]},{n:'Curveball',k:.8,brk:[1.2,-6.5]},{n:'Cutter',k:.95,brk:[-2.6,-.8]},{n:'Sinker',k:.97,brk:[1.8,-3.2]}];
// the ground right around home plate, drawn again at eight times the detail
const HOME=9;function plate(){return canvasTex(2048,2048,(c,w,h)=>{const s=w/HOME,X=m=>(m+HOME/2)*s,Z=m=>(m+HOME/2)*s;c.fillStyle='#8f5f41';c.fillRect(0,0,w,h);noise(c,w,h,.05,60000,'60,30,10');
 // chalk, scuffed where the batters dig in
 const L=(x0,z0,x1,z1,lw=.1)=>{for(let k=0;k<2600*Math.hypot(x1-x0,z1-z0);k++){const u=Math.random(),e=(Math.random()+Math.random()-1)*lw*.62;const nx=-(z1-z0),nz=x1-x0,l=Math.hypot(nx,nz);c.fillStyle=`rgba(240,238,232,${.25+Math.random()*.4})`;c.fillRect(X(x0+(x1-x0)*u+nx/l*e),Z(z0+(z1-z0)*u+nz/l*e),4,4)}};
 for(const a of [-1.52,.30]){L(a,-.9,a+1.22,-.9);L(a,.93,a+1.22,.93);L(a,-.9,a,.93);L(a+1.22,-.9,a+1.22,.93)}L(-1.52,-1.52,-4.5,-4.5);L(1.52,-1.52,4.5,-4.5);
 for(const sx of [-1,1])for(let k=0;k<14;k++){const x=sx*(.65+Math.random()*.7),z=-.55+Math.random()*1.1;const g=c.createRadialGradient(X(x),Z(z),0,X(x),Z(z),s*.22);g.addColorStop(0,'rgba(92,56,36,.45)');g.addColorStop(1,'rgba(92,56,36,0)');c.fillStyle=g;c.fillRect(X(x)-s*.25,Z(z)-s*.25,s*.5,s*.5)}
 c.fillStyle='rgba(50,28,18,.5)';c.beginPath();c.moveTo(X(-.235),Z(-.235));c.lineTo(X(.235),Z(-.235));c.lineTo(X(.235),Z(.02));c.lineTo(X(0),Z(.24));c.lineTo(X(-.235),Z(.02));c.fill();
 c.fillStyle='#e9e8e4';c.beginPath();c.moveTo(X(-.216),Z(-.216));c.lineTo(X(.216),Z(-.216));c.lineTo(X(.216),Z(0));c.lineTo(X(0),Z(.216));c.lineTo(X(-.216),Z(0));c.fill();noise(c,w,h,.03,20000,'80,50,30');
 // it melts into the ground around it
 c.globalCompositeOperation='destination-in';const g=c.createRadialGradient(w/2,h/2,s*2.9,w/2,h/2,s*3.75);g.addColorStop(0,'#000');g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(0,0,w,h)},{})}
function ground(){return canvasTex(2048,2048,(c,w,h)=>{const s=w/170,X=m=>(m+85)*s,Z=m=>(m+150)*s;      // x -85..85, z -150..20
 c.fillStyle='#4b7236';c.fillRect(0,0,w,h);
 for(let i=-30;i<30;i++)for(let j=-30;j<30;j++){if((i+j)%2)continue;c.save();c.translate(X(0),Z(0));c.rotate(Math.PI/4);c.fillStyle='rgba(255,255,255,.055)';c.fillRect(i*6*s,j*6*s,6*s,6*s);c.restore()}
 noise(c,w,h,.07,80000,'10,40,10');
 // the infield dirt: an arc 95 ft from the mound, the grass inside the base paths, the mound and the plate circle
 c.fillStyle='#8f5f41';c.beginPath();c.moveTo(X(0),Z(4));c.lineTo(X(-30),Z(-26));c.arc(X(0),Z(MOUND),28.96*s,Math.PI+Math.atan2(7.6,30)*.9,-Math.atan2(7.6,30)*.9);c.lineTo(X(0),Z(4));c.fill();
 c.fillStyle='#4b7236';c.beginPath();c.moveTo(X(0),Z(-1.6));c.lineTo(X(-17.8),Z(-19.4));c.lineTo(X(0),Z(-37.2));c.lineTo(X(17.8),Z(-19.4));c.closePath();c.fill();
 noise(c,w,h,.05,40000,'10,40,10');c.fillStyle='#8f5f41';c.beginPath();c.arc(X(0),Z(MOUND),2.74*s,0,7);c.fill();c.beginPath();c.arc(X(0),Z(0),3.96*s,0,7);c.fill();
 noise(c,w,h,.06,30000,'60,30,10');
 c.strokeStyle='rgba(255,255,255,.85)';c.lineWidth=s*.1;c.beginPath();c.moveTo(X(0),Z(0));c.lineTo(X(-105),Z(-105));c.moveTo(X(0),Z(0));c.lineTo(X(105),Z(-105));c.stroke();
 c.strokeRect(X(-1.52),Z(-.9),1.22*s,1.83*s);c.strokeRect(X(.3),Z(-.9),1.22*s,1.83*s);
 c.fillStyle='#f8fafc';c.beginPath();c.moveTo(X(-.216),Z(-.216));c.lineTo(X(.216),Z(-.216));c.lineTo(X(.216),Z(0));c.lineTo(X(0),Z(.216));c.lineTo(X(-.216),Z(0));c.fill();
 for(const [x,z] of [[19.4,-19.4],[0,-38.8],[-19.4,-19.4]])c.fillRect(X(x)-.19*s,Z(z)-.19*s,.38*s,.38*s);
 c.fillStyle='#f1f5f9';c.fillRect(X(-.3),Z(MOUND)-.05*s,.6*s,.15*s)},{})}
export async function start(el,done,hud){
 const S=await stage(el,{bg:'#02040c',bloom:.38,exposure:1.02,fov:38,hfov:30,envI:.6,env:'night',ground:'#4a3a28'});const {scene,camera}=S;scene.fog=new THREE.Fog('#02040c',90,260);
 nightSky(scene);
 const gr=new THREE.Mesh(new THREE.PlaneGeometry(170,170),turfMat(ground(),{dirt:1}));gr.rotation.x=-Math.PI/2;gr.position.set(0,0,-65);gr.receiveShadow=true;scene.add(gr);
 const pm=turfMat(plate(),{dirt:1,fade:1});const pl=new THREE.Mesh(new THREE.PlaneGeometry(HOME,HOME),pm);pl.rotation.x=-Math.PI/2;pl.position.set(0,.004,0);pl.receiveShadow=true;scene.add(pl);
 const out=new THREE.Mesh(new THREE.PlaneGeometry(600,600),new THREE.MeshStandardMaterial({color:'#0b1a10',roughness:1}));out.rotation.x=-Math.PI/2;out.position.y=-.03;scene.add(out);
 const mound=new THREE.Mesh(new THREE.CylinderGeometry(1.2,2.74,.25,32),new THREE.MeshStandardMaterial({color:'#8d5f3c',roughness:1}));mound.position.set(0,.125,MOUND);mound.receiveShadow=true;scene.add(mound);
 scene.add(new THREE.HemisphereLight("#9db8ff","#13200f",.45));
 const key=new THREE.DirectionalLight("#fff7e8",2.5);key.position.set(-20,40,25);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-25,right:25,top:10,bottom:-45,near:1,far:120});key.shadow.bias=-.0004;scene.add(key);
 // the outfield wall: padded, with the distances painted on
 const N=64,wallP=[],wallUV=[],idx=[];for(let i=0;i<=N;i++){const phi=-48+96*i/N,r=fence(clamp(phi,-45,45)),a=phi*Math.PI/180;const x=Math.sin(a)*r,z=-Math.cos(a)*r;wallP.push(x,0,z,x,2.44,z);wallUV.push(i/N*8,0,i/N*8,1);if(i<N){const b=i*2;idx.push(b,b+2,b+1,b+1,b+2,b+3)}}
 const wg=new THREE.BufferGeometry();wg.setAttribute('position',new THREE.Float32BufferAttribute(wallP,3));wg.setAttribute('uv',new THREE.Float32BufferAttribute(wallUV,2));wg.setIndex(idx);wg.computeVertexNormals();
 const wallT=canvasTex(512,128,(c,w,h)=>{c.fillStyle='#0f3d24';c.fillRect(0,0,w,h);noise(c,w,h,.15,4000);c.fillStyle='#facc15';c.fillRect(0,0,w,7);c.strokeStyle='rgba(0,0,0,.35)';c.lineWidth=2;for(let x=0;x<w;x+=64){c.beginPath();c.moveTo(x,8);c.lineTo(x,h);c.stroke()}},{});wallT.wrapS=THREE.RepeatWrapping;
 scene.add(new THREE.Mesh(wg,new THREE.MeshStandardMaterial({map:wallT,side:THREE.DoubleSide,roughness:.8})));
 for(const [phi,t] of [[-45,'330'],[-22.5,'375'],[0,'400'],[22.5,'375'],[45,'330']]){const a=phi*Math.PI/180,r=fence(phi)-.05;const m=new THREE.Mesh(new THREE.PlaneGeometry(2.4,1.1),new THREE.MeshBasicMaterial({transparent:true,map:canvasTex(256,128,(c,w,h)=>{c.font='900 92px "Barlow Condensed",Impact,sans-serif';c.fillStyle='#f8fafc';c.textAlign='center';c.textBaseline='middle';c.fillText(t,w/2,h/2+6)})}));
  m.position.set(Math.sin(a)*r,1.25,-Math.cos(a)*r);m.lookAt(0,1.25,0);scene.add(m)}
 const foulM=new THREE.MeshBasicMaterial({color:'#fde047'});for(const sx of [-1,1]){const p=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,14,8),foulM);const r=fence(45)+.3;p.position.set(sx*Math.sin(Math.PI/4)*r,7,-Math.cos(Math.PI/4)*r);scene.add(p)}
 // the stands: one sloped bowl behind the wall, 12 rows deep, full of fans
 {const M=60,sp=[],si=[];for(let i=0;i<=M;i++){const phi=-47+94*i/M,a=phi*Math.PI/180,R=fence(clamp(phi,-45,45))+3;for(const [dr,y] of [[0,2.2],[17.5,13.6],[18,16.5]])sp.push(Math.sin(a)*(R+dr),y,-Math.cos(a)*(R+dr));if(i<M){const b=i*3;si.push(b,b+3,b+1,b+1,b+3,b+4,b+1,b+4,b+2,b+2,b+4,b+5)}}
  const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));sg.setIndex(si);sg.computeVertexNormals();scene.add(new THREE.Mesh(sg,new THREE.MeshStandardMaterial({color:'#0b1224',roughness:.9,side:THREE.DoubleSide})))}
 const rows=[];for(let r=0;r<12;r++)rows.push({n:190,at:t=>{const phi=-45+90*t,a=phi*Math.PI/180,R=fence(phi)+3.6+r*1.42;return new THREE.Vector3(Math.sin(a)*R,2.2+r*.93,-Math.cos(a)*R)},face:0});
 // an upper deck, set back and hung over the lower one, with its own rail and lights
 {const M=60,sp=[],si=[];for(let i=0;i<=M;i++){const phi=-47+94*i/M,a=phi*Math.PI/180,R=fence(clamp(phi,-45,45))+3;for(const [dr,y] of [[15,17.0],[15,18.4],[33,31.5],[34,35]])sp.push(Math.sin(a)*(R+dr),y,-Math.cos(a)*(R+dr));if(i<M)for(let k=0;k<3;k++){const b=i*4+k;si.push(b,b+4,b+1,b+1,b+4,b+5)}}
  const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));sg.setIndex(si);sg.computeVertexNormals();scene.add(new THREE.Mesh(sg,new THREE.MeshStandardMaterial({color:'#121a2e',roughness:.85,side:THREE.DoubleSide})))}
 for(let r=0;r<12;r++)rows.push({n:200,at:t=>{const phi=-45+90*t,a=phi*Math.PI/180,R=fence(phi)+18.8+r*1.42;return new THREE.Vector3(Math.sin(a)*R,18.4+r*1.04,-Math.cos(a)*R)}});
 const fans=crowd(scene,rows,{dim:.2,pal:['#1d4ed8','#e8ecf2','#b91c1c','#e8ecf2','#1d4ed8','#475569','#facc15','#1f2937']});
 // light towers and the big board
 const lampM=new THREE.MeshBasicMaterial({color:'#fffdf0'}),steel=new THREE.MeshStandardMaterial({color:'#334155',metalness:.6,roughness:.4});
 for(const phi of [-60,-30,30,60]){const a=phi*Math.PI/180,R=Math.abs(phi)>45?70:128;const x=Math.sin(a)*R,z=-Math.cos(a)*R;const m=new THREE.Mesh(new THREE.CylinderGeometry(.5,.8,42,8),steel);m.position.set(x,21,z);scene.add(m);
  for(let k=0;k<3;k++)for(let j=0;j<4;j++){const l=new THREE.Mesh(new THREE.BoxGeometry(1.3,.9,.3),lampM);l.position.set(x+(j-1.5)*1.5*Math.cos(a),42+k*1.1,z+(j-1.5)*1.5*Math.sin(a));l.lookAt(0,0,0);scene.add(l)}glare(scene,new THREE.Vector3(x*.99,43,z*.99),26,.5)}
 const boardT=canvasTex(1024,512,(c,w,h)=>{c.fillStyle='#020617';c.fillRect(0,0,w,h);const g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,'#ff4fd8');g.addColorStop(1,'#22d3ee');c.fillStyle=g;c.font='italic 900 150px "Barlow Condensed",Impact,sans-serif';c.textAlign='center';c.fillText('BFS',w/2,190);c.font='900 92px "Barlow Condensed",Impact,sans-serif';c.fillStyle='#f8fafc';c.fillText('HOME RUN DERBY',w/2,330);
  c.fillStyle='rgba(255,255,255,.06)';for(let y=0;y<h;y+=6)c.fillRect(0,y,w,2)});
 const board=new THREE.Mesh(new THREE.PlaneGeometry(26,13),new THREE.MeshBasicMaterial({map:boardT,toneMapped:false}));board.position.set(-30,43,-158);board.lookAt(0,4,0);scene.add(board);
 // the strike zone (faint), the ball and its glowing trail
 const zoneL=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-ZONE.w/2,ZONE.lo,0),new THREE.Vector3(ZONE.w/2,ZONE.lo,0),new THREE.Vector3(ZONE.w/2,ZONE.hi,0),new THREE.Vector3(-ZONE.w/2,ZONE.hi,0)]),new THREE.LineBasicMaterial({color:'#e2e8f0',transparent:true,opacity:.28}));scene.add(zoneL);
 const ballT=canvasTex(256,128,(c,w,h)=>{c.fillStyle='#f5f5f4';c.fillRect(0,0,w,h);noise(c,w,h,.05,3000);c.strokeStyle='#dc2626';c.lineWidth=3;c.setLineDash([4,4]);c.beginPath();for(let x=0;x<=w;x+=2)c.lineTo(x,h/2+Math.sin(x/w*Math.PI*4)*h*.3);c.stroke()});
 const ball=new THREE.Mesh(new THREE.SphereGeometry(BR,20,14),new THREE.MeshStandardMaterial({map:ballT,roughness:.6,color:'#e5e5e5'}));ball.castShadow=true;scene.add(ball);ball.visible=false;
 const TR=90,trP=new Float32Array(TR*3),trail=new THREE.Line(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(trP,3)),new THREE.LineBasicMaterial({color:'#7dd3fc',transparent:true,opacity:.85,blending:THREE.AdditiveBlending}));trail.frustumCulled=false;scene.add(trail);let trN=0;
 // the players and the bat
 const pitcher=await player('pitcher','#b91c1c','#f8fafc',Math.floor(rand(11,59)));scene.add(pitcher.obj);
 // the delivery is a real recorded pitch: his back foot starts on the rubber and the ball leaves his hand where the recording lets it go
 const PYAW=.55,REL=-.025;pitcher.obj.rotation.y=PYAW;{const a=new THREE.Vector3(.70,0,-.5).applyAxisAngle(new THREE.Vector3(0,1,0),PYAW);pitcher.obj.position.set(-a.x,.25,MOUND-a.z)}pitcher.move('pitch',{at:-1.3,rate:0,hold:true,cut:true});setPose(pitcher,{gR:.55},1);
 pitcher.obj.updateMatrixWorld(true);const P0=pitcher.at('pitch',REL,'RightHandMiddle1');
 const _kh=new THREE.Vector3(0,1.95,0),_kp=a=>[a.obj.position,a.obj.position.clone().add(_kh)];S.keep=()=>hit&&hit.t>.15?[]:[].concat(_kp(batter),_kp(pitcher)).filter(Boolean);   // keep the players on screen
 const batter=await player('baseball','#1d4ed8','#f8fafc',27,'BFS');batter.obj.position.set(-1.14,0,.12);batter.obj.rotation.y=Math.PI/2;scene.add(batter.obj);
 // the swing is recorded too: he waits in his stance, strides as the pitch comes, and goes when you tap. bt is where he is in it
 // (seconds before contact). The barrel's path is set by BAT (his own frame: x toward the pitcher, z out over the plate)
 const SET=-.66,LOAD=-.17;let bt=SET;batter.move('swing',{at:SET,rate:0,hold:true,cut:true});batter.rate=60;setPose(batter,{gR:.92,gL:.92,upR:[0,1,0],upL:[0,1,0]},1,true);
 const BAT=[[-.7,-.14,.93,-.28],[-.22,-.24,.88,-.34],[-.14,-.46,.62,-.62],[-.09,-.84,.22,-.46],[-.045,-.78,-.10,.62],[0,.02,-.16,.98],[.04,.78,-.06,.62],[.08,.98,.12,-.06],[.13,.62,.32,-.7],[.2,-.2,.44,-.86],[.3,-.8,.25,-.5],[.9,-.72,.42,-.5]];
 const batAt=t=>{let k=1;while(k<BAT.length-1&&BAT[k][0]<t)k++;const a=BAT[k-1],b=BAT[k],u=clamp((t-a[0])/(b[0]-a[0]),0,1);return new THREE.Vector3(lerp(a[1],b[1],u),lerp(a[2],b[2],u),lerp(a[3],b[3],u)).normalize()};
 const woodT=canvasTex(64,512,(c,w,h)=>{c.fillStyle='#c4935a';c.fillRect(0,0,w,h);for(let k=0;k<60;k++){c.strokeStyle=`rgba(${90+Math.random()*40|0},55,25,${.06+Math.random()*.16})`;c.lineWidth=.5+Math.random()*1.6;const x=Math.random()*w;c.beginPath();c.moveTo(x,0);c.bezierCurveTo(x+4,h*.3,x-5,h*.7,x+2,h);c.stroke()}c.fillStyle='rgba(20,14,10,.55)';c.fillRect(0,h*.70,w,h*.30);c.fillStyle='rgba(20,16,14,.8)';c.fillRect(w*.3,h*.24,w*.4,h*.07)});
 const bat=new THREE.Mesh(new THREE.LatheGeometry([[0,0],[.022,.001],[.025,.012],[.021,.022],[.0125,.034],[.012,.16],[.0135,.30],[.019,.44],[.028,.58],[.0325,.70],[.033,.80],[.031,.845],[.022,.858],[0,.862]].map(q=>new THREE.Vector2(...q)),20),new THREE.MeshPhysicalMaterial({map:woodT,roughness:.42,clearcoat:.5,clearcoatRoughness:.3}));bat.castShadow=true;scene.add(bat);
 const _q=new THREE.Quaternion(),_y=new THREE.Vector3(0,1,0),bdir=batAt(SET);let aimW=0,aimP=null;
 // both hands on the handle: the barrel follows its path, drawn to the ball at contact; the wrists turn so the palms close round it
 const holdBat=dt=>{const hL=batter.bones.LeftHandMiddle1.getWorldPosition(new THREE.Vector3()),want=batAt(bt);batter.obj.getWorldQuaternion(_q);const inv=_q.clone().invert();
  if(bt<LOAD-.05){want.x+=Math.sin(S.t*2.1)*.05;want.z+=Math.cos(S.t*1.7)*.05;want.normalize()}   // the little waggle while he waits
  if(aimP){const w=Math.exp(-((bt/.032)**2));if(w>.01)want.lerp(aimP.clone().sub(hL).normalize().applyQuaternion(inv),w).normalize()}
  bdir.lerp(want,swing?1:1-Math.exp(-dt*9)).normalize();const d=bdir.clone().applyQuaternion(_q);bat.quaternion.setFromUnitVectors(_y,d);bat.position.copy(hL).addScaledVector(d,-.055);
  for(const [k,s_] of [['R','Right'],['L','Left']]){const a=batter.bones[s_+'Hand'].getWorldPosition(new THREE.Vector3()).sub(batter.bones[s_+'ForeArm'].getWorldPosition(new THREE.Vector3())).applyQuaternion(inv);const u=k==='R'?a.cross(bdir):bdir.clone().cross(a);if(u.lengthSq()>1e-4){u.normalize();batter.pose['up'+k]=[u.x,u.y,u.z]}}};
 let LV=1,D=0,n=0,hrs=0,pts=0,streak=0,longest=0,phase='intro',pitch=null,swing=null,hit=null,resT=0,res=null,takes=0,gold=false,waitT=0;
 const bug=()=>{S.bug(`PITCH ${Math.min(n+1,10)} OF 10${gold?' · GOLDEN BALL':''}`,`${hrs} HR · ${pts} PTS`);hud(`Pitch ${Math.min(n+1,10)}/10 · ${hrs} HR · ${pts} pts`)};
 const camHome=()=>{if(camera.aspect<.9){camera.position.set(-.42,1.8,5.0);camera.lookAt(-.5,.9,-12)}else{camera.position.set(.2,1.72,4.3);camera.lookAt(-.2,1.0,-12)}};   // on a tall phone he stands further back and left, so the batter fits
camHome();
 const newPitch=()=>{const lvl=n/9;const nn=n+Math.round(D*6),types=nn<2?[0]:nn<4?[0,1]:nn<6?[0,1,2]:[0,1,2,3,4];const type=types[Math.floor(Math.random()*types.length)];const P=PITCH[type];
  const mph=lerp(60+D*14,79+D*16,lvl)*P.k*rand(.97,1.03);const inZ=Math.random()<.8-D*.15;
  const tgt=inZ?new THREE.Vector3(rand(-.17,.17),rand(.58,1.0),0):new THREE.Vector3((Math.random()<.5?-1:1)*rand(.32,.45),rand(.35,1.25),0);
  const p0=P0.clone(),T=p0.distanceTo(tgt)/(mph*.44704),a=new THREE.Vector3(P.brk[0],P.brk[1]-G,0);
  const v0=tgt.clone().sub(p0).sub(a.clone().multiplyScalar(.5*T*T)).divideScalar(T);
  pitch={type,mph,inZ:Math.abs(tgt.x)<ZONE.w/2+BR&&tgt.y>ZONE.lo-BR&&tgt.y<ZONE.hi+BR,p0,v0,a,T,t:-1.25,tgt,thrown:false};bug();S.tip(n===0?'Tap ON the ball as it reaches the plate':D<.5?`${P.n} coming`:'')};   // the pitch is called out only at the lower levels: reading it yourself is the skill
 const ballAt=t=>pitch.p0.clone().addScaledVector(pitch.v0,t).addScaledVector(pitch.a,.5*t*t);
 const toScreen=v=>{const p=v.clone().project(camera),r=S.renderer.domElement.getBoundingClientRect();return {x:(p.x+1)/2*r.width,y:(1-p.y)/2*r.height,h:r.height}};
 const SWING=.15;   // seconds from the tap until the bat reaches the plate
 const doSwing=p=>{if(phase!=='pitch'||swing||!pitch)return;swing={t:0,at:pitch.t+SWING,tap:p,b0:bt};S.tip('');const sc=toScreen(ballAt(pitch.T)),off=clamp((p.y-sc.y)/(sc.h*.1),-2,2);aimP=ballAt(pitch.T).add(new THREE.Vector3(0,-off*.09,0));SND.swish()};
 S.onDown=p=>doSwing(p);
 // on a keyboard: a marker you steer with the arrows shows where the barrel will go; the space bar swings through it
 const pci=new THREE.Mesh(new THREE.RingGeometry(.075,.092,36),new THREE.MeshBasicMaterial({color:'#facc15',transparent:true,opacity:.9,depthTest:false}));pci.renderOrder=9;pci.position.set(0,(ZONE.lo+ZONE.hi)/2,.01);pci.visible=!S.touch;scene.add(pci);
 S.act={down:()=>{const sc=toScreen(pci.position);doSwing({x:sc.x,y:sc.y,h:sc.h})}};
 const fly=(ev,la,phi,from)=>{const v=ev*.44704,a=phi*Math.PI/180,l=la*Math.PI/180;return {p:from?from.clone():new THREE.Vector3(.1,.9,-.2),v:new THREE.Vector3(Math.sin(a)*Math.cos(l)*v,Math.sin(l)*v,-Math.cos(a)*Math.cos(l)*v),t:0,ev,la,phi,landed:false,hr:false,wall:false}};
 const accel=(v,h)=>{const s=v.length(),hz=Math.hypot(v.x,v.z)||1;
  // drag against the motion; backspin lift at right angles to it, in the vertical plane of the flight
  const lift=new THREE.Vector3(-v.x/hz*v.y,hz,-v.z/hz*v.y).normalize().multiplyScalar(KL*s*s);v.addScaledVector(v,-KD*s*h).addScaledVector(lift,h);v.y-=G*h};
 const stepFly=(f,h)=>{accel(f.v,h);f.p.addScaledVector(f.v,h);
  const r=Math.hypot(f.p.x,f.p.z),phi=Math.atan2(f.p.x,-f.p.z)*180/Math.PI;
  if(!f.landed&&!f.hr&&Math.abs(phi)<=45&&r>=fence(phi)){if(f.p.y>2.44)f.hr=true;else if(!f.wall){f.wall=true;f.v.x*=-.3;f.v.z*=-.3;f.p.addScaledVector(new THREE.Vector3(f.p.x,0,f.p.z).normalize(),-.1);SND.thud()}}
  if(f.p.y<BR){if(!f.landed)f.landed=true;f.p.y=BR;f.v.y*=-.35;f.v.x*=.6;f.v.z*=.6}};
 // the distance Statcast would report: where the flight would come down on the field
 const project=(ev,la,phi,from)=>{const f=fly(ev,la,phi,from);for(let i=0;i<4000&&f.p.y>0;i++){accel(f.v,.005);f.p.addScaledVector(f.v,.005)}return Math.hypot(f.p.x,f.p.z)/FT};
 const result=(kind,big,sub)=>{res=kind;resT=S.t;S.call(big,kind==='hr'?'gold':kind==='ball'?'good':'bad',sub)};
 const contact=()=>{const pb=ballAt(pitch.T),sc=toScreen(pb);const tap=swing.tap;const e=swing.at-pitch.T;        // e > 0: late
  // forgiving on a phone: your thumb only needs to land near the ball (a big target), and the timing window is a quarter second
  const dy=(tap.y-sc.y)/(sc.h*.1),dx=(tap.x-sc.x)/(sc.h*.16);const reach=Math.hypot(dx,dy*.8);
  const ms=Math.round(Math.abs(e)*1000);
  if(Math.abs(e)>.13-D*.04||reach>1.15-D*.25){S.grade(Math.abs(e)>.13-D*.04?(e<0?'WAY EARLY':'WAY LATE'):reach>1.15-D*.25&&dy<0?'SWUNG OVER IT':'SWUNG UNDER IT','bad',Math.abs(e)>.13-D*.04?`${e<0?'Early':'Late'} by ${ms} ms`:'Tap right on the ball');return false}
  // contact quality: timing matters most, then how square you hit it. Tuned to derby hitters: a well-timed swing is 105-112 mph off
  // the bat, a perfect one up to 117, and the launch angle sits in the home-run window (24-34 degrees) when you tap the middle of the ball
  // chasing a pitch out of the zone: you can still hit it, but never square (a real hitter's discipline is part of the game)
  const chase=!pitch.inZ,sq=clamp((1-Math.abs(dy)*.3-Math.pow(Math.abs(e)/.13,1.5)*.45-Math.abs(dx)*.08)*(chase?.72:1),0,1);
  const ev=Math.round(clamp(72+45*Math.pow(sq,.85),45,118)),la=Math.round(clamp(27+dy*30,-25,75)),phi=Math.round(e/.13*44);   // no dice: the same swing gives the same ball
  const tq=Math.abs(e)<.025?'PERFECT TIMING':Math.abs(e)<.06?'ON TIME':e<0?'A BIT EARLY':'A BIT LATE';
  const cq=sq>.82&&la>=20&&la<=36?'BARRELED':la>45?'GOT UNDER IT':la<8?'TOPPED IT':sq>.6?'SOLID CONTACT':'OFF THE END';
  if(chase&&cq!=='BARRELED'){S.grade('CHASED A BALL','ok',`Out of the zone · ${ev} mph off the bat. Let those go: a taken ball doesn't use a pitch`)}else
  S.grade(cq==='BARRELED'?'BARRELED!':tq,cq==='BARRELED'||(sq>.85&&Math.abs(e)<.025)?'perfect':sq>.55?'good':'ok',`${cq==='BARRELED'?tq.toLowerCase():cq.toLowerCase()} · ${ev} mph off the bat`);
  hit=fly(ev,la,phi,pb);hit.ft=Math.round(project(ev,la,phi,pb));ball.visible=true;trN=0;SND.crack();S.shake(.05);
  if(sq>.8&&la>18&&la<40)S.slowmo(.35,.5);return true};
 const stance=()=>{bt=SET;batter.move('swing',{at:SET,rate:0,hold:true,fade:.4});pitcher.move('pitch',{at:-1.3,rate:0,hold:true,fade:.5})};
 const nextPitch=()=>{n++;bug();if(n>=10){finish();return}phase='wait';waitT=S.t;ball.visible=false;hit=null;aimP=null;stance();swing=null;pitch=null;camHome();trail.visible=false};
 S.onFrame=(dt,t)=>{
  {const a=S.axis();if(!swing&&(a.x||a.y))pci.position.set(clamp(pci.position.x+a.x*dt*.95,-.6,.6),clamp(pci.position.y+a.y*dt*.95,.25,1.4),.01);pci.visible=!S.touch&&!hit&&(phase==='wait'||phase==='pitch')}
  if(swing){swing.t+=dt;bt=swing.t<SWING?lerp(swing.b0,0,swing.t/SWING):Math.min(.72,bt+dt)}else if(phase==='pitch'&&pitch)bt=clamp(pitch.t-pitch.T,SET,LOAD);else bt=Math.max(SET,bt-dt*.7);
  if(batter.mv)batter.mv.t=batter.mv.m.key/batter.mv.m.fps+bt;
  pitcher.update(dt);batter.update(dt);holdBat(dt);fans.update(t,dt);
  if(phase!=='pitch'&&pitcher.mv&&pitch)pitcher.mv.t+=dt;   // he finishes his follow-through
  if(phase==='wait'&&t-waitT>.9){phase='pitch';newPitch()}
  if(phase==='pitch'&&pitch){pitch.t+=dt;
   if(pitcher.mv)pitcher.mv.t=Math.max(0,pitcher.mv.m.key/pitcher.mv.m.fps+pitch.t+REL);
   if(pitch.t<0){ball.visible=pitch.t>-.62;pitcher.bones.RightHandMiddle1.getWorldPosition(ball.position)}   // in his hand until he lets it go
   if(window.__bfs3dAuto&&!swing&&pitch.t>=pitch.T-SWING-dt*.5){const sc=toScreen(ballAt(pitch.T));doSwing({x:sc.x,y:sc.y,h:sc.h})}   // test hook
   if(pitch.t>=0){if(!pitch.thrown){pitch.thrown=true;ball.visible=true;SND.tone(160,.06,.15)}
    if(!hit){ball.position.copy(ballAt(Math.min(pitch.t,pitch.T+.25)));ball.rotation.x+=dt*40}
    if(swing&&!swing.done&&pitch.t>=swing.at){swing.done=true;contact()}
    if(!hit&&pitch.t>pitch.T+.3&&!res){
     if(swing){streak=0;gold=false;result('k','STRIKE','Swing and a miss')}
     else if(!pitch.inZ&&takes<3){takes++;result('ball','BALL','Good eye: you get that pitch back')}
     else{streak=0;result('k','STRIKE','Looking. Swing at strikes')}
     phase='res'}}}
  if(hit){for(let k=0;k<6;k++)stepFly(hit,dt/6);hit.t+=dt;ball.position.copy(hit.p);
   if(trN<TR){trP.set([hit.p.x,hit.p.y,hit.p.z],trN*3);trN++;trail.geometry.setDrawRange(0,trN);trail.geometry.attributes.position.needsUpdate=true;trail.visible=true}
   // the broadcast camera: up and behind home, following the ball out
   if(hit.t>.15){camera.position.lerp(new THREE.Vector3(hit.p.x*.15,lerp(1.72,14,clamp(hit.t,0,1)),lerp(4.1,26,clamp(hit.t,0,1))),dt*2.5);camera.lookAt(hit.p.x*.8,Math.max(2,hit.p.y*.8),Math.min(-10,hit.p.z*.85))}
   if(!res&&(hit.hr||hit.landed||hit.wall&&hit.t>1||hit.t>7)){phase='res';
    const phi=Math.atan2(hit.p.x,-hit.p.z)*180/Math.PI,stat=`${hit.ft} ft · ${hit.ev} mph · ${hit.la}°`;
    if(hit.hr){hrs++;streak++;S.combo(streak,streak>=3?2:1);S.haptic([30,30,80]);const v=Math.min(13,7+Math.max(0,Math.floor((hit.ft-350)/20)))*(gold?2:1);pts+=v;longest=Math.max(longest,hit.ft);SND.cheer(1.3);SND.horn();fans.cheer(1);S.confetti(hit.p.clone(),120);
     result('hr',hit.ft>=450?'MOONSHOT!':gold?'GOLDEN HOMER!':'GONE!',`${stat} · +${v}`);gold=streak>=3&&!gold;if(gold)setTimeout(()=>S.call('GOLDEN BALL','gold','Next homer counts double'),1300)}
    else{streak=0;gold=false;SND.groan();
     if(Math.abs(hit.phi)>45||Math.abs(phi)>45)result('foul','FOUL BALL',stat);
     else if(hit.la<10)result('out','GROUNDER',`${hit.ev} mph · ${hit.la}°. Tap a touch lower on the ball`);
     else if(hit.la>48)result('out','POP UP',`${hit.la}°. Tap a touch higher on the ball`);
     else if(hit.wall)result('out','OFF THE WALL',`${stat}. Inches short`);
     else{const need=Math.round(fence(clamp(hit.phi,-45,45))/FT),short_=Math.max(0,need-hit.ft);
      result('out',hit.ev<88?'WEAK CONTACT':'CAUGHT AT THE TRACK',`Fair, but ${short_} ft short of the ${need} ft wall · ${hit.ev} mph · ${hit.la}°${hit.ev<103?'. Square it up: time it better':''}`)}}}}
  if(res&&t-resT>(res==='hr'?2.6:res==='ball'?1.1:1.6)){const was=res;res=null;if(was==='ball'){phase='wait';waitT=t;ball.visible=false;pitch=null;swing=null;pitcher.move('pitch',{at:-1.3,rate:0,hold:true,fade:.5});return}if(S.again(was!=='hr'))n--;nextPitch()}};
 const finish=()=>{phase='done';setTimeout(()=>{const sc=Math.min(100,pts);S.stop();done(S.pay(LV,sc),`${hrs} home run${hrs===1?'':'s'}${longest?`, longest ${longest} ft`:''}.`+S.record('hr',LV,sc))},900)};
 bug();LV=await S.intro({id:'hr',sport:'Baseball',title:'Home Run Derby',how:['Ten pitches. Tap ON the ball right as it reaches the plate.','Early pulls it, late pushes it the other way. Tap under the ball to lift it, over it to drive it.','Take a ball outside the zone and you get the pitch back. Three homers in a row earns a golden ball worth double.'],keys:[['Space','swing'],['← → ↑ ↓','move the bat marker to where the ball is going']]});D=lvD(LV);phase='wait';waitT=S.t;
 return {stop:()=>S.stop()}}
