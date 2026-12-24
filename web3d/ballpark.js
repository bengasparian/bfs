// The night ballpark the baseball games share: the field, the wall, the stands and the lights, the ball and its trail, the hitter
// with his bat and the pitcher on the mound. derby.js and baseball.js are played in it.
import {THREE,netTexture,turfMat,glare,sky,daylight,canvasTex,noise,crowd,seatMat,clamp,lerp,setPose,swapMitt} from './core.js';
import {FT,fence,MOUND,ZONE,BR} from './ballgame.js';
import {handTo} from './contact.js';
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
// how high the ground is at a spot (only the mound rises)
const MR=2.743,MC=.457;
export const moundH=(x,z)=>{const r=Math.hypot(x,z-MOUND-MC);if(r>=MR)return 0;const u=Math.min(1,(MR-r)/1.5),e=.254*u*u*(3-2*u),f=z-MOUND-.152;return Math.max(0,Math.min(e,f>0?.254-f/12:.254))};
function ground(){return canvasTex(2048,2048,(c,w,h)=>{const s=w/170,X=m=>(m+85)*s,Z=m=>(m+150)*s;      // x -85..85, z -150..20
 c.fillStyle='#4b7236';c.fillRect(0,0,w,h);
 for(let i=-30;i<30;i++)for(let j=-30;j<30;j++){if((i+j)%2)continue;c.save();c.translate(X(0),Z(0));c.rotate(Math.PI/4);c.fillStyle='rgba(255,255,255,.055)';c.fillRect(i*6*s,j*6*s,6*s,6*s);c.restore()}
 noise(c,w,h,.07,80000,'10,40,10');
 // the infield dirt: an arc 95 ft from the mound, the grass inside the base paths, the mound and the plate circle
 c.fillStyle='#8f5f41';c.beginPath();c.moveTo(X(0),Z(4));c.lineTo(X(-30),Z(-26));c.arc(X(0),Z(MOUND),28.96*s,Math.PI+Math.atan2(7.6,30)*.9,-Math.atan2(7.6,30)*.9);c.lineTo(X(0),Z(4));c.fill();
 c.fillStyle='#4b7236';c.beginPath();c.moveTo(X(0),Z(-1.6));c.lineTo(X(-17.8),Z(-19.4));c.lineTo(X(0),Z(-37.2));c.lineTo(X(17.8),Z(-19.4));c.closePath();c.fill();
 noise(c,w,h,.05,40000,'10,40,10');c.fillStyle='#8f5f41';c.beginPath();c.arc(X(0),Z(MOUND+MC),2.74*s,0,7);c.fill();c.beginPath();c.arc(X(0),Z(0),3.96*s,0,7);c.fill();
 noise(c,w,h,.06,30000,'60,30,10');
 c.strokeStyle='rgba(255,255,255,.85)';c.lineWidth=s*.1;c.beginPath();c.moveTo(X(0),Z(0));c.lineTo(X(-105),Z(-105));c.moveTo(X(0),Z(0));c.lineTo(X(105),Z(-105));c.stroke();
 c.strokeRect(X(-1.52),Z(-.9),1.22*s,1.83*s);c.strokeRect(X(.3),Z(-.9),1.22*s,1.83*s);
 c.fillStyle='#f8fafc';c.beginPath();c.moveTo(X(-.216),Z(-.216));c.lineTo(X(.216),Z(-.216));c.lineTo(X(.216),Z(0));c.lineTo(X(0),Z(.216));c.lineTo(X(-.216),Z(0));c.fill();
 c.fillStyle='#f1f5f9';c.fillRect(X(-.3),Z(MOUND)-.05*s,.6*s,.15*s)},{})}
export function park(S,o={}){const {scene}=S;
 const H=o.hour||{k:'night'};sky(scene,H);
 const gr=new THREE.Mesh(new THREE.PlaneGeometry(170,170),turfMat(ground(),{dirt:1}));gr.rotation.x=-Math.PI/2;gr.position.set(0,0,-65);gr.receiveShadow=true;scene.add(gr);
 const pm=turfMat(plate(),{dirt:1,fade:1});const pl=new THREE.Mesh(new THREE.PlaneGeometry(HOME,HOME),pm);pl.rotation.x=-Math.PI/2;pl.position.set(0,.004,0);pl.receiveShadow=true;scene.add(pl);
 const out=new THREE.Mesh(new THREE.PlaneGeometry(600,600),new THREE.MeshStandardMaterial({color:'#0b1a10',roughness:1}));out.rotation.x=-Math.PI/2;out.position.y=-.03;scene.add(out);
 // the mound, to the rule book: 18 feet across, its middle 18 inches in front of the rubber, ten inches high, down an inch a foot to the plate
 {const n=22,q=48,P=[],I=[];for(let i=0;i<=n;i++)for(let j=0;j<q;j++){const r=MR*i/n,a=j/q*Math.PI*2,x=Math.sin(a)*r,z=MOUND+MC+Math.cos(a)*r;P.push(x,moundH(x,z)+(i===n?-.01:.004),z);if(i<n){const k=i*q+j,l=i*q+(j+1)%q;I.push(k,k+q,l,l,k+q,l+q)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setIndex(I);g.computeVertexNormals();const mound=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:'#8d5f3c',roughness:1}));mound.receiveShadow=true;scene.add(mound);
  const rub=new THREE.Mesh(new THREE.BoxGeometry(.61,.03,.152),new THREE.MeshStandardMaterial({color:'#eef1f4',roughness:.6}));rub.position.set(0,.249,MOUND-.076);rub.receiveShadow=true;scene.add(rub)}
 // the bags: 18 inches square, square with the base lines, first and third inside them
 {const s=.457,r=.02,sh=new THREE.Shape(),q=s/2-r;sh.moveTo(-q,-q);sh.lineTo(q,-q);sh.lineTo(q,q);sh.lineTo(-q,q);sh.closePath();const g=new THREE.ExtrudeGeometry(sh,{depth:.045,bevelEnabled:true,bevelThickness:.02,bevelSize:r,bevelSegments:4});g.rotateX(-Math.PI/2);const m=new THREE.MeshStandardMaterial({color:'#eceff2',roughness:.62});const o=s*Math.SQRT1_2;for(const [x,z] of [[19.4,-19.4],[0,-38.8],[-19.4,-19.4]]){const b=new THREE.Mesh(g,m);b.position.set(x-Math.sign(x)*o,.018,z);b.rotation.y=Math.PI/4;b.castShadow=b.receiveShadow=true;scene.add(b)}}
 const hemi=new THREE.HemisphereLight("#9db8ff","#13200f",.45);scene.add(hemi);
 const key=new THREE.DirectionalLight("#fff7e8",2.5);key.position.set(-20,40,25);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-25,right:25,top:10,bottom:-45,near:1,far:120});key.shadow.bias=-.0004;scene.add(key);daylight(H,key,hemi);
 // the outfield wall: padded, with the distances painted on
 const N=64,wallP=[],wallUV=[],idx=[];for(let i=0;i<=N;i++){const phi=-48+96*i/N,r=fence(clamp(phi,-45,45)),a=phi*Math.PI/180;const x=Math.sin(a)*r,z=-Math.cos(a)*r;wallP.push(x,0,z,x,2.44,z);wallUV.push(i/N*8,0,i/N*8,1);if(i<N){const b=i*2;idx.push(b,b+2,b+1,b+1,b+2,b+3)}}
 const wg=new THREE.BufferGeometry();wg.setAttribute('position',new THREE.Float32BufferAttribute(wallP,3));wg.setAttribute('uv',new THREE.Float32BufferAttribute(wallUV,2));wg.setIndex(idx);wg.computeVertexNormals();
 const wallT=canvasTex(512,128,(c,w,h)=>{c.fillStyle='#0f3d24';c.fillRect(0,0,w,h);noise(c,w,h,.15,4000);c.fillStyle='#facc15';c.fillRect(0,0,w,7);c.strokeStyle='rgba(0,0,0,.35)';c.lineWidth=2;for(let x=0;x<w;x+=64){c.beginPath();c.moveTo(x,8);c.lineTo(x,h);c.stroke()}},{});wallT.wrapS=THREE.RepeatWrapping;
 scene.add(new THREE.Mesh(wg,new THREE.MeshStandardMaterial({map:wallT,side:THREE.DoubleSide,roughness:.8})));
 for(const [phi,t] of [[-45,'330'],[-22.5,'375'],[0,'400'],[22.5,'375'],[45,'330']]){const a=phi*Math.PI/180,r=fence(phi);const at=f=>{const q=clamp(f,-45,45)*Math.PI/180,R=fence(clamp(f,-45,45));return[Math.sin(q)*R,-Math.cos(q)*R]},A=at(phi-1.2),Z=at(phi+1.2);let nx=-(Z[1]-A[1]),nz=Z[0]-A[0];const nl=Math.hypot(nx,nz);nx/=nl;nz/=nl;const m=new THREE.Mesh(new THREE.PlaneGeometry(2.4,1.1),new THREE.MeshBasicMaterial({transparent:true,map:canvasTex(256,128,(c,w,h)=>{c.font='900 92px "Barlow Condensed",Impact,sans-serif';c.fillStyle='#f8fafc';c.textAlign='center';c.textBaseline='middle';c.fillText(t,w/2,h/2+6)})}));
  m.position.set(Math.sin(a)*r+nx*.12,1.25,-Math.cos(a)*r+nz*.12);m.lookAt(m.position.x+nx,1.25,m.position.z+nz);     // flat on the wall, which isn't square to the plate
  scene.add(m)}
 const foulM=new THREE.MeshBasicMaterial({color:'#fde047'});for(const sx of [-1,1]){const p=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,14,8),foulM);const r=fence(45)+.3;p.position.set(sx*Math.sin(Math.PI/4)*r,7,-Math.cos(Math.PI/4)*r);scene.add(p)}
 // the stands: steps of seats behind the wall and down both foul lines to behind the plate, two decks, full of fans
 const rows=[],arc=t=>{const phi=-46+92*t,a=phi*Math.PI/180,R=fence(clamp(phi,-45,45))+3;return [Math.sin(a)*R,-Math.cos(a)*R,Math.sin(a),-Math.cos(a)]};
 // along the foul lines the wall runs 16 m off the line, then bends round behind the plate
 const FL_=16.5,PL=100.9,q2=Math.SQRT1_2,side=[];{const L=PL-9,arcL=FL_*Math.PI/2,tot=2*(FL_+L+arcL);const half=d=>{if(d<FL_)return [q2*(PL+d),-q2*(PL-d),q2,-q2];d-=FL_;if(d<L){const k=PL-d;return [q2*(k+FL_),-q2*(k-FL_),q2,q2]}d-=L;const u=Math.min(1,d/arcL),e=q2*(9+FL_),R=lerp(Math.hypot(e,q2*(FL_-9)),17.8,u),ph=lerp(Math.atan2(e,-q2*(FL_-9)),Math.PI,u);return [Math.sin(ph)*R,-Math.cos(ph)*R,Math.sin(ph),-Math.cos(ph)]};
  side.len=tot;side.at=t=>{const d=t*tot;if(d<=tot/2)return half(d);const h=half(tot-d);return [-h[0],h[1],-h[2],h[3]]}}
 const deck=(at,len,seg,n,y0,dr,dy,off,mat,riser)=>{const sp=[],uv=[],si=[];for(let i=0;i<=seg;i++){const [x,z,nx,nz]=at(i/seg);for(let r=0;r<n;r++){const o0=off+r*dr,o1=o0+dr,y=y0+r*dy;for(const [o,yy,v] of [[o0,r?y-dy:y-.6,0],[o0,y+.42,1],[o1,y,1]]){sp.push(x+nx*o,yy,z+nz*o);uv.push(i/seg,v)}}if(i<seg)for(let r=0;r<n;r++){const b=(i*n+r)*3,c=b+n*3;si.push(b,c,b+1,b+1,c,c+1,b+1,c+1,b+2,b+2,c+1,c+2)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(si);g.computeVertexNormals();const m=seatMat(len,'#1d3a6b',H.lit);m.side=THREE.DoubleSide;const me=new THREE.Mesh(g,m);scene.add(me);
  for(let r=0;r<n;r++)rows.push({n:Math.round((len+r*dr*1.2)/.66),at:t=>{const [x,z,nx,nz]=at(t),o=off+r*dr+dr*.62;return new THREE.Vector3(x+nx*o,y0+r*dy,z+nz*o)}})};
 const band=(at,seg,L,color)=>{const sp=[],si=[],n=L.length;for(let i=0;i<=seg;i++){const [x,z,nx,nz]=at(i/seg);for(const [o,y] of L)sp.push(x+nx*o,y,z+nz*o);if(i<seg)for(let k=0;k<n-1;k++){const b=i*n+k;si.push(b,b+n,b+1,b+1,b+n,b+n+1)}}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));g.setIndex(si);g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color,roughness:.85,side:THREE.DoubleSide}));scene.add(m)};
 deck(arc,175,60,12,2.2,1.42,.93,.2);deck(arc,200,60,12,18.4,1.42,1.04,15.2);band(arc,60,[[17.3,13.3],[17.8,17],[15,17],[15,18.6]],'#121a2e');band(arc,60,[[32.2,30.8],[33.5,35.5]],'#121a2e');
 deck(side.at,side.len,150,13,1.2,1.0,.62,.35);deck(side.at,side.len*1.1,150,10,13.6,1.05,.8,10.6);band(side.at,150,[[13.4,8.8],[13.6,12],[10.4,12],[10.4,13.8]],'#121a2e');band(side.at,150,[[21.2,21],[22,25]],'#121a2e');
 {const sp=[],uv=[],si=[],M=150;for(let i=0;i<=M;i++){const [x,z]=side.at(i/M);sp.push(x,0,z,x,1.2,z);uv.push(i/M*30,0,i/M*30,1);if(i<M){const b=i*2;si.push(b,b+2,b+1,b+1,b+2,b+3)}}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(si);g.computeVertexNormals();scene.add(new THREE.Mesh(g,new THREE.MeshStandardMaterial({map:wallT,side:THREE.DoubleSide,roughness:.8})))}
 // behind the plate: a strip of dirt, a padded wall in the park's colors, and the net over it that keeps foul balls off the front rows
 {const M=56,strip=(o0,y0,o1,y1,m)=>{const P=[],U=[],I=[];for(let i=0;i<=M;i++){const u=i/M,[x,z,nx,nz]=side.at(.5+(u-.5)*54/side.len),k=-1.2*Math.min(1,Math.sin(Math.PI*u)*2.4)-.05,a=k+o0*Math.min(1,Math.sin(Math.PI*u)*3),b=k+o1;P.push(x+nx*a,y0,z+nz*a,x+nx*b,y1,z+nz*b);U.push(u,0,u,1);if(i<M){const b=i*2;I.push(b,b+2,b+1,b+1,b+2,b+3)}}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setIndex(I);g.computeVertexNormals();const q=new THREE.Mesh(g,m);scene.add(q);return q};
  strip(-4,.012,0,.012,new THREE.MeshStandardMaterial({color:'#8d5f3c',roughness:1,side:THREE.DoubleSide})).receiveShadow=true;
  const pad=canvasTex(2048,128,(c,w,h)=>{c.fillStyle='#17356b';c.fillRect(0,0,w,h);noise(c,w,h,.10,9000);for(let x=0;x<w;x+=128){const g=c.createLinearGradient(x,0,x+128,0);g.addColorStop(0,'rgba(0,0,0,.42)');g.addColorStop(.08,'rgba(255,255,255,.10)');g.addColorStop(.9,'rgba(0,0,0,.05)');g.addColorStop(1,'rgba(0,0,0,.42)');c.fillStyle=g;c.fillRect(x,0,128,h)}c.fillStyle='#e8ecf2';c.fillRect(0,0,w,5);c.font='italic 800 62px "Barlow Condensed",sans-serif';c.textAlign='center';c.textBaseline='middle';for(let k=0;k<4;k++)c.fillText('BFS BASEBALL',w*(k+.5)/4,h*.56)},{});
  strip(0,0,0,1.35,new THREE.MeshStandardMaterial({map:pad,roughness:.75,side:THREE.DoubleSide,emissive:'#ffffff',emissiveMap:pad,emissiveIntensity:H.k==='day'?.10:.22}));
  const nt=netTexture(1,1);nt.wrapS=nt.wrapT=THREE.RepeatWrapping;nt.repeat.set(130,19);strip(0,1.35,0,9,new THREE.MeshBasicMaterial({map:nt,color:'#1a2030',transparent:true,opacity:.30,depthWrite:false,side:THREE.DoubleSide}))}
 const fans=crowd(scene,rows,{dim:H.fans||.2,pal:['#1d4ed8','#e8ecf2','#b91c1c','#e8ecf2','#1d4ed8','#475569','#facc15','#1f2937']});
 // light towers and the big board
 const lampM=new THREE.MeshBasicMaterial({color:H.lamp||'#fffdf0'}),steel=new THREE.MeshStandardMaterial({color:'#334155',metalness:.6,roughness:.4});
 for(const phi of [-60,-30,30,60]){const a=phi*Math.PI/180,R=Math.abs(phi)>45?108:128;const x=Math.sin(a)*R,z=-Math.cos(a)*R;const m=new THREE.Mesh(new THREE.CylinderGeometry(.5,.8,42,8),steel);m.position.set(x,21,z);scene.add(m);
  for(let k=0;k<3;k++)for(let j=0;j<4;j++){const l=new THREE.Mesh(new THREE.BoxGeometry(1.3,.9,.3),lampM);l.position.set(x+(j-1.5)*1.5*Math.cos(a),42+k*1.1,z+(j-1.5)*1.5*Math.sin(a));l.lookAt(0,0,0);scene.add(l)}if(H.k!=='day')glare(scene,new THREE.Vector3(x*.99,43,z*.99),26,.5)}
 const boardC=document.createElement('canvas');boardC.width=1024;boardC.height=512;const boardT=new THREE.CanvasTexture(boardC);boardT.colorSpace=THREE.SRGBColorSpace;boardT.anisotropy=4;
 // the big board: draw(c, w, h) paints it; call it again whenever the score changes
 const paint=f=>{const c=boardC.getContext('2d',{willReadFrequently:true}),w=1024,h=512;c.fillStyle='#020617';c.fillRect(0,0,w,h);f(c,w,h);c.fillStyle='rgba(255,255,255,.06)';for(let y=0;y<h;y+=6)c.fillRect(0,y,w,2);boardT.needsUpdate=true};if(o.board)paint(o.board);
 const board=new THREE.Mesh(new THREE.PlaneGeometry(26,13),new THREE.MeshBasicMaterial({map:boardT,toneMapped:false}));board.position.set(-30,43,-158);board.lookAt(0,4,0);scene.add(board);
 return {fans,paint,key}}
// the strike zone (faint), the ball and its glowing trail
export function ballAndZone(scene){
 const zoneL=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-ZONE.w/2,ZONE.lo,0),new THREE.Vector3(ZONE.w/2,ZONE.lo,0),new THREE.Vector3(ZONE.w/2,ZONE.hi,0),new THREE.Vector3(-ZONE.w/2,ZONE.hi,0)]),new THREE.LineBasicMaterial({color:'#e2e8f0',transparent:true,opacity:.28}));scene.add(zoneL);
 const ballT=canvasTex(256,128,(c,w,h)=>{c.fillStyle='#f5f5f4';c.fillRect(0,0,w,h);noise(c,w,h,.05,3000);c.strokeStyle='#dc2626';c.lineWidth=3;c.setLineDash([4,4]);c.beginPath();for(let x=0;x<=w;x+=2)c.lineTo(x,h/2+Math.sin(x/w*Math.PI*4)*h*.3);c.stroke()});
 const ball=new THREE.Mesh(new THREE.SphereGeometry(BR,20,14),new THREE.MeshStandardMaterial({map:ballT,roughness:.6,color:'#e5e5e5'}));ball.castShadow=true;scene.add(ball);ball.visible=false;
 const TR=90,trP=new Float32Array(TR*3),trail=new THREE.Line(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(trP,3).setUsage(THREE.DynamicDrawUsage)),new THREE.LineBasicMaterial({color:'#7dd3fc',transparent:true,opacity:.85,blending:THREE.AdditiveBlending}));trail.frustumCulled=false;scene.add(trail);let trN=0;
 return {zoneL,ball,trail,reset(){trN=0;trail.visible=false},add(p){if(trN>=TR)return;for(let i=trN;i<TR;i++)trP.set([p.x,p.y,p.z],i*3);trN++;/* (the rest waits at its end: a line that grows stops the graphics chip) */trail.geometry.attributes.position.needsUpdate=true;trail.visible=true}}}
// the hitter: his swing is a recorded one. H.bt is where he is in it (seconds before contact); hold(dt) puts the bat in his hands
export const SET=-.66,LOAD=-.17,SWING=.15;   // SWING: seconds from the tap until the bat reaches the plate
export function hitter(S,batter){const {scene}=S;let aimP=null,on=true;const H={bt:SET,swinging:false,st:{left:false},bu:0,by:.8},hB=()=>H.st.left?'RightHandMiddle1':'LeftHandMiddle1';
 // the barrel's path (his own frame: x toward the pitcher, z out over the plate)
 const BAT=[[-.7,-.14,.93,-.28],[-.22,-.24,.88,-.34],[-.14,-.46,.62,-.62],[-.09,-.84,.22,-.46],[-.045,-.78,-.10,.62],[0,.02,-.16,.98],[.04,.78,-.06,.62],[.08,.98,.12,-.06],[.13,.62,.32,-.7],[.2,-.2,.44,-.86],[.3,-.8,.25,-.5],[.9,-.72,.42,-.5]];
 const batAt=t=>{let k=1;while(k<BAT.length-1&&BAT[k][0]<t)k++;const a=BAT[k-1],b=BAT[k],u=clamp((t-a[0])/(b[0]-a[0]),0,1);return new THREE.Vector3(lerp(a[1],b[1],u)*(H.st.left?-1:1),lerp(a[2],b[2],u),lerp(a[3],b[3],u)).normalize()};
 const woodT=canvasTex(64,512,(c,w,h)=>{c.fillStyle='#c4935a';c.fillRect(0,0,w,h);for(let k=0;k<60;k++){c.strokeStyle=`rgba(${90+Math.random()*40|0},55,25,${.06+Math.random()*.16})`;c.lineWidth=.5+Math.random()*1.6;const x=Math.random()*w;c.beginPath();c.moveTo(x,0);c.bezierCurveTo(x+4,h*.3,x-5,h*.7,x+2,h);c.stroke()}c.fillStyle='rgba(20,14,10,.55)';c.fillRect(0,h*.70,w,h*.30);c.fillStyle='rgba(20,16,14,.8)';c.fillRect(w*.3,h*.24,w*.4,h*.07)});
 const bat=new THREE.Mesh(new THREE.LatheGeometry([[0,0],[.022,.001],[.025,.012],[.021,.022],[.0125,.034],[.012,.16],[.0135,.30],[.019,.44],[.028,.58],[.0325,.70],[.033,.80],[.031,.845],[.022,.858],[0,.862]].map(q=>new THREE.Vector2(...q)),20),new THREE.MeshPhysicalMaterial({map:woodT,roughness:.42,clearcoat:.5,clearcoatRoughness:.3}));bat.castShadow=true;scene.add(bat);
 const _q=new THREE.Quaternion(),_y=new THREE.Vector3(0,1,0),bdir=batAt(SET);
 // both hands on the handle: the barrel follows its path, drawn to the ball at contact; the wrists turn so the palms close round it
 const _hb=new THREE.Vector3(),_ht=new THREE.Vector3(),holdBat=dt=>{if(H.bu>.02){// squared round: the bat lies level across both hands, out in front of the plate
   const L=H.st.left,a=batter.bones[hB()].getWorldPosition(_hb),b=batter.bones[L?'LeftHandMiddle1':'RightHandMiddle1'].getWorldPosition(new THREE.Vector3()),d=b.sub(a).normalize();bdir.lerp(d.clone().applyQuaternion(batter.obj.getWorldQuaternion(_q).clone().invert()),1-Math.exp(-dt*26)).normalize();const w=bdir.clone().applyQuaternion(batter.obj.getWorldQuaternion(_q));bat.quaternion.setFromUnitVectors(_y,w);bat.position.copy(a).addScaledVector(w,-.06);return}
  const hL=batter.bones[hB()].getWorldPosition(new THREE.Vector3()),want=batAt(H.bt);batter.obj.getWorldQuaternion(_q);const inv=_q.clone().invert();
  if(H.bt<LOAD-.05){want.x+=Math.sin(S.t*2.1)*.05;want.z+=Math.cos(S.t*1.7)*.05;want.normalize()}   // the little waggle while he waits
  if(aimP){const w=Math.exp(-((H.bt/.032)**2));if(w>.01)want.lerp(aimP.clone().sub(hL).normalize().applyQuaternion(inv),w).normalize()}
  bdir.lerp(want,H.swinging?1:1-Math.exp(-dt*9)).normalize();const d=bdir.clone().applyQuaternion(_q);bat.quaternion.setFromUnitVectors(_y,d);bat.position.copy(hL).addScaledVector(d,-.055);
   // the top hand is on the handle too, a hand's width up, all the way through (a man who finishes with one hand lets go once the ball is hit)
   {const L=H.st.left,w=H.st.one?1-clamp((H.bt-.15)/.12,0,1):1;if(w>.01&&batter.body){handTo(batter,L?'Left':'Right',_ht.copy(hL).addScaledVector(d,.092),null,w);if(batter.afterContact)batter.afterContact()}}
  for(const [k,s_] of [['R','Right'],['L','Left']]){const a=batter.bones[s_+'Hand'].getWorldPosition(new THREE.Vector3()).sub(batter.bones[s_+'ForeArm'].getWorldPosition(new THREE.Vector3())).applyQuaternion(inv);const u=k==='R'?a.cross(bdir):bdir.clone().cross(a);if(u.lengthSq()>1e-4){u.normalize();batter.pose['up'+k]=[u.x,u.y,u.z]}}};
 return Object.assign(H,{bat,aim(p){aimP=p},hold(dt){if(on){holdBat(dt);H.fall=null;return}const F=H.fall;if(!F||F.b>3)return;
   // it leaves his hands with what they gave it, turns over once, and bounces on whichever end comes down first
   const n=Math.max(1,Math.ceil(dt/.008)),h=dt/n;for(let q=0;q<n;q++){F.v.y-=9.81*h;bat.position.addScaledVector(F.v,h);const l=F.w.length();if(l>1e-3)bat.quaternion.premultiply(_q.setFromAxisAngle(_ht.copy(F.w).divideScalar(l),l*h));
    _hb.set(0,.86,0).applyQuaternion(bat.quaternion);const a=bat.position.y,b=a+_hb.y,lo=Math.min(a,b);if(lo<.034){bat.position.y+=.034-lo;const end=b<a?1:-1,lv=Math.abs(_hb.y);if(F.v.y<0)F.v.y*=-.28;F.v.x*=.72;F.v.z*=.72;
     // the other end falls to the ground after it
     _ht.set(-_hb.z,0,_hb.x).multiplyScalar(end);if(_ht.lengthSq()>1e-6)_ht.normalize();if(lv<.02){F.w.multiplyScalar(.6);F.b+=h*8;if(F.w.length()<.3)F.b=9}else F.w.multiplyScalar(.80).addScaledVector(_ht,end*Math.min(1.2,lv*2.6))}}},
  // he turns to face the pitcher and slides his top hand up the barrel. on: 0..1, y: how high he holds it
  square(on,dt,y){const L=H.st.left,m=L?-1:1,was=H.bu;H.bu+=clamp(on-H.bu,-dt*6,dt*5);H.by=lerp(H.by,clamp(y,.45,1.25),1-Math.exp(-dt*12));if(H.bu<=0){if(was>0)H.stance(.2);return}const u=H.bu*H.bu*(3-2*H.bu);if(batter.mv&&!batter.mv.out)batter.moveOut(.14);
   batter.obj.position.x=-m*(1.14-.50*u);batter.obj.position.z=.12-.10*u;batter.obj.rotation.y=m*(Math.PI/2+1.35*u);batter.rate=16;const h=lerp(1.2,H.by,u),k=clamp((1.0-h)/.5,0,1),A=[m*.10,h,.40],T=[-m*.27,h+.06,.46];setPose(batter,{Spine:[0,1,.30+.35*k],Head:[0,1,.1],[L?'hR':'hL']:A,[L?'hL':'hR']:T,eR:[-1,-.7,-.2],eL:[1,-.7,-.2],gR:.8,gL:.8,RightUpLeg:[-.24,-1,.45+.4*k],RightLeg:[-.03,-1,-.46-.4*k],LeftUpLeg:[.24,-1,.45+.4*k],LeftLeg:[.03,-1,-.46-.4*k]},1)},
  stance(fade=.4){H.bu=0;H.bt=SET;H.swinging=false;aimP=null;on=true;bat.visible=true;bat.rotation.set(0,0,0);const L=H.st.left;batter.obj.position.set(L?1.14:-1.14,0,.12);batter.obj.rotation.set(0,L?-Math.PI/2:Math.PI/2,0);bdir.copy(batAt(SET));batter.rate=60;setPose(batter,{gR:.92,gL:.92,upR:[0,1,0],upL:[0,1,0]},1,true);batter.move(L?'swing_m':'swing',{at:SET,rate:0,hold:true,fade,cut:!fade})},
 // who is up: the side he hits from and how he does it
  who(st){H.st=st;batter.styles={...(batter.styles||{}),swing:swingOf(st)}},
  // after the swing he drops the bat and it lies where it fell
  drop(){if(!on)return;on=false;const s=H.st.left?1:-1;H.fall={v:new THREE.Vector3(s*.7,.5,1.5),w:new THREE.Vector3(1.6,s*2.2,-s*3.2),b:0}},
  put(){if(batter.mv&&!(H.bu>.02))batter.mv.t=batter.mv.m.key/batter.mv.m.fps+H.bt}})}
// the pitcher: a recorded delivery. His back foot starts on the rubber and the ball leaves his hand where the recording lets it go
export const REL=-.025;const PYAW=.55;
const hash=n=>{let h=7;for(const c of String(n||''))h=(h*31+c.charCodeAt(0))>>>0;return h},bell=(t,a,b,c,d)=>t<=a||t>=d?0:t<b?smooth_((t-a)/(b-a)):t>c?smooth_((d-t)/(d-c)):1,smooth_=u=>u*u*(3-2*u);
// how a pitcher throws, always the same for the same man: the hand he throws with, his arm slot (up over the top, three-quarter, out to
// the side), how high he kicks, and his rhythm. o.on: a runner is watching, so he pitches from the stretch with a quick slide step
export const pitcherStyle=(name,o={})=>{const h=hash(name),left=o.left??h%10<3,slot=[-.16,0,0,.24,.44][(h>>>4)%5],kick=[-.25,0,.18,.34][(h>>>8)%4],beat=o.on?'step':['even','slow','hitch','even','quick'][(h>>>11)%5];return {left,slot,kick:o.on?-.75:kick,beat,arm:slot>.3?'Sidearm':slot>.1?'Low three-quarter':slot<0?'Over the top':'Three-quarter'}};
const BEAT={even:[[-1.25,-1.3],[0,0]],slow:[[-1.25,-1.3],[-.55,-.70],[-.35,-.38],[0,0]],hitch:[[-1.25,-1.3],[-.95,-.80],[-.58,-.70],[-.32,-.33],[0,0]],quick:[[-1.25,-1.3],[-.95,-1.2],[-.5,-.52],[0,0]],step:[[-1.25,-1.02],[-.62,-.98],[-.40,-.42],[0,0]]};
// where in the recording he is, t seconds before he lets go (after it, both run together)
export const beatAt=(st,t)=>{const L=BEAT[st&&st.beat]||BEAT.even;if(t>=0)return t;if(t<=L[0][0])return L[0][1];let k=1;while(L[k][0]<t)k++;const a=L[k-1],b=L[k];return lerp(a[1],b[1],(t-a[0])/(b[0]-a[0]))};
const slotOf=st=>[['Spine',[Math.sin(PYAW)*-1,0,Math.cos(PYAW)],t=>st.slot*bell(t,-.42,-.12,.06,.42)],['RightArm',[Math.sin(PYAW)*-1,0,Math.cos(PYAW)],t=>st.slot*.9*bell(t,-.30,-.08,.04,.25)],['LeftUpLeg',[-1,0,0],t=>st.kick*bell(t,-1.05,-.82,-.58,-.32)],['LeftLeg',[1,0,0],t=>st.kick*.9*bell(t,-1.05,-.82,-.62,-.36)],['Spine',[1,0,0],t=>-.10*Math.max(0,st.kick)*bell(t,-1,-.8,-.55,-.3)]];
// how a hitter stands and strides: which side, how deep he sits, how far his hands are wound, a big leg kick, a toe tap or no stride at all,
// and whether he finishes with one hand
export const hitterStyle=(name,o={})=>{const h=hash(name+'h');return {left:o.left??h%10<4,sit:[0,.10,.22,.05][(h>>>3)%4],coil:[0,.16,.28,-.08][(h>>>6)%4],kick:[.85,.30,0,.55][(h>>>9)%4],one:(h>>>12)%3===0,up:[0,-.10,.12][(h>>>14)%3]}};
const swingOf=st=>[['LeftUpLeg',[-1,0,0],t=>st.sit*bell(t,-9,-8,-.30,-.05)],['RightUpLeg',[-1,0,0],t=>st.sit*bell(t,-9,-8,-.30,-.05)],['LeftLeg',[1,0,0],t=>st.sit*2*bell(t,-9,-8,-.30,-.05)],['RightLeg',[1,0,0],t=>st.sit*2*bell(t,-9,-8,-.30,-.05)],['Spine',[1,0,0],t=>(st.sit*.5+st.up)*bell(t,-9,-8,-.32,-.1)],['Spine1',[0,1,0],t=>-st.coil*bell(t,-9,-8,-.24,-.08)],
 ['LeftUpLeg',[-1,0,0],t=>st.kick*bell(t,-.60,-.42,-.30,-.12)],['LeftLeg',[1,0,0],t=>st.kick*1.35*bell(t,-.60,-.42,-.32,-.14)],
 ...(st.one?[['RightArm',[0,1,0],t=>-.9*bell(t,.16,.34,8,9)],['RightForeArm',[0,1,0],t=>-.5*bell(t,.16,.36,8,9)]]:[])];
export function onMound(p,st={left:false,slot:0,kick:0,beat:'even'}){const m=st.left?-1:1,mv=st.left?'pitch_m':'pitch';p.st=st;p.styles={...(p.styles||{}),pitch:slotOf(st)};swapMitt(p,st.left);p.obj.rotation.set(0,PYAW*m,0);const a=new THREE.Vector3(.70*m,0,-.5).applyAxisAngle(new THREE.Vector3(0,1,0),PYAW*m);p.obj.position.set(-a.x,.25,MOUND-a.z);p.move(mv,{at:BEAT[st.beat][0][1],rate:0,hold:true,cut:true});if(p.feet)for(const s in p.feet){p.feet[s].on=false;p.feet[s].e.set(0,0,0);p.feet[s].st=-1}setPose(p,{gR:.55,gL:.55},1);
 p.obj.updateMatrixWorld(true);return p.at(mv,REL,st.left?'LeftHandMiddle1':'RightHandMiddle1')}
