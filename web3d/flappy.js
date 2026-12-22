// Flappy Dunk (2D, like the original): tap to bounce the ball up and drop it through each hoop from above. Clip the rim and it
// bounces off; miss a hoop, or fall off the bottom, and the run is over. A clean swish is worth double, three in a row sets the ball on
// fire. Hoops are evenly spaced (about a second and a half apart) and each one is always within reach of the last: never more than
// a couple of taps higher or a short fall lower. At higher levels the game is faster, the rims are narrower and hoops move.
// Drawn on a 2D canvas (crisp on every phone); the menus, sounds, streaks and records come from the 3D core like the other games.
import {stage,lvD,SND,clamp,lerp,rand} from './core.js';
const VIEW=10;            // the screen is 10 units tall
const G=24,FLAP=7.6,BR=.34,FLOOR=1.1,CEIL=VIEW-.35;   // FLOOR: only the lowest a hoop sits; there's no floor, the ball can fall off the screen
export async function start(el,done,hud){
 const S=await stage(el,{bg:'#05060f',bloom:0});S.renderer.domElement.style.display='none';
 const cv=document.createElement('canvas');cv.className='a3c2d';cv.style.cssText='position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
 S.ui.parentNode.insertBefore(cv,S.ui);const c=cv.getContext('2d');
 let W=0,H=0,DPR=1,U=1;const fit=()=>{const r=cv.getBoundingClientRect();DPR=Math.min(2,devicePixelRatio||1);W=r.width;H=r.height;cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);U=H/VIEW};
 fit();new ResizeObserver(fit).observe(cv);
 const LV=await S.intro({id:'fd',sport:'Arcade',title:'Flappy Dunk',keys:[['Space ↑','flap']],how:['Tap to bounce the ball up, then drop it through each hoop from above.','Clip the rim and it bounces off. Fly past a hoop without scoring, or fall off the bottom, and the run is over.','A clean swish is worth double (triple once you are on fire); three in a row and you are on fire. Faster, narrower and moving hoops at higher levels.']}),D=lvD(LV);
 const RIM=.82-D*.2,SPD0=4.1+D*1.1,GAP=6.4-D*.4;          // rim half-width, scroll speed, distance between hoops (units)
 let x=0,y=5,vy=0,score=0,swishes=0,streak=0,phase='ready',dead=false,spd=SPD0,deadT=0,rot=0,flapT=9;
 const hoops=[],parts=[],pops=[];let nextX=7,lastY=5;
 // every hoop can be swished: checked by planning perfect runs of 60 hoops at every level (research/flappy_fair.mjs). That is why
 // the speed tops out, and why the climb to or from a moving hoop is smaller
 const VMAX=5.8;let mv0=0;
 const addHoop=()=>{const mov=hoops.length>3&&Math.random()<D*.85?rand(.4,.8+D*.4):0,lo=Math.max(FLOOR+1.6,lastY-2),hi=Math.max(lo+.2,Math.min(CEIL-1.6,lastY+(mov||mv0?.7:1.7)));const hy=rand(lo,hi);lastY=hy;mv0=mov;
  hoops.push({x:nextX,y0:hy,y:hy,ph:rand(0,6),mov,done:false,touched:false,sw:0});nextX+=GAP*rand(.95,1.08)};
 for(let i=0;i<6;i++)addHoop();
 const tick=()=>{hud(`${score} pts · ${swishes} swish${swishes===1?'':'es'}`);S.bug(`FLAPPY DUNK · ${['ROOKIE','PRO','ALL-STAR','MVP','LEGEND'][LV-1]}`,`${score}`)};tick();S.tip('Tap to flap');
 let vxo=0;   // the ball's own sideways speed on top of the scroll (from bouncing off a rim); it fades back to 0
 const flap=()=>{if(dead)return;if(phase==='ready'){phase='play';S.tip('')}vy=FLAP;flapT=0;SND.tone(520,.05,.07,'triangle',760)};
 cv.addEventListener('pointerdown',e=>{e.preventDefault();flap()});S.act={down:flap};S.onArrow=c=>{if(c==='ArrowUp'||c==='KeyW')flap()};
 const burst=(px,py,n,cols,sp=5)=>{for(let i=0;i<n;i++){const a=rand(0,Math.PI*2),v=rand(1,sp);parts.push({x:px,y:py,vx:Math.cos(a)*v,vy:Math.sin(a)*v+2,l:rand(.5,1),c:cols[i%cols.length],r:rand(.05,.12)})}};
 const die=why=>{if(dead)return;dead=true;deadT=0;S.haptic(120);SND.groan();S.call('GAME OVER','bad',why);
  setTimeout(()=>{const sc=Math.min(100,score*3);S.stop();done(S.pay(LV,sc),`${score} point${score===1?'':'s'} from ${hoops.filter(h=>h.scored).length+gone} hoop${hoops.filter(h=>h.scored).length+gone===1?'':'s'} (${swishes} swish${swishes===1?'':'es'}) in Flappy Dunk.`+S.record('fd',LV,sc))},1500)};
 let gone=0,T=0;
 // ---- drawing helpers (world units -> pixels; the ball sits a third of the way across the screen)
 const camX=()=>x-W/U*.32,PX=wx=>(wx-camX())*U,PY=wy=>H-wy*U;
 // the arena behind: rows of real-looking people (the same crowd picture as the 3D games) in dark stands, thrown a little out of focus so
 // the ball and the hoops stay the sharpest things on screen. Painted once into two wide tiles, quiet and cheering, that scroll slowly
 const mk=(w,h)=>{const k=document.createElement('canvas');k.width=w;k.height=h;return k};let TILE=null,hype=0;const TW=1536,TH=864;
 {const im=new Image();im.onload=()=>{const A=mk(1024,640),a=A.getContext('2d',{willReadFrequently:true});a.drawImage(im,0,0);const base=a.getImageData(0,0,1024,320),mask=a.getImageData(0,320,1024,320),PAL=[[29,78,216],[226,232,240],[185,28,28],[250,204,21],[51,65,85],[30,58,138]];
   const sets=PAL.map(col=>{const k=mk(1024,320),x=k.getContext('2d'),d=x.createImageData(1024,320);for(let q=0;q<d.data.length;q+=4){const m=mask.data[q]/255;for(let u=0;u<3;u++)d.data[q+u]=base.data[q+u]*(1-m+m*col[u]/235);d.data[q+3]=base.data[q+3]}x.putImageData(d,0,0);return k});
   const seats=[];for(let r_=0;r_<11;r_++){const sc=lerp(.34,.86,r_/10),n=Math.round(TW/(66*sc));for(let k=0;k<n;k++)if(Math.random()>.06)seats.push([(k+.5+rand(-.12,.12))/n*TW,r_,sc,Math.floor(rand(0,8)),Math.floor(rand(0,6)),rand(.7,1)])}
   TILE=[0,1].map(up=>{const k=mk(TW,TH),x=k.getContext('2d');const g=x.createLinearGradient(0,0,0,TH);g.addColorStop(0,'#04060c');g.addColorStop(1,'#0b1020');x.fillStyle=g;x.fillRect(0,0,TW,TH);
    const yOf=r_=>TH*(.13+.87*Math.pow((r_+1)/11,1.12));for(let r_=0;r_<11;r_++){const y0=yOf(r_),sc=lerp(.34,.86,r_/10);x.fillStyle='#0d1424';x.fillRect(0,y0-46*sc,TW,100*sc);x.fillStyle='rgba(120,150,210,.10)';x.fillRect(0,y0-46*sc,TW,2);
     for(const [sx,q,z,cell,col,br] of seats){if(q!==r_)continue;const w_=128*z,h_=160*z,on=up&&Math.sin(sx*7.3)>-.75;for(const off of [0,TW,-TW]){if(sx+off<-w_||sx+off>TW+w_)continue;x.globalAlpha=br;x.drawImage(sets[col],cell*128,on?160:0,128,160,sx+off-w_/2,y0-h_*(on?.80:.62),w_,h_)}x.globalAlpha=1}}
    const b=mk(TW/3,TH/3),y=b.getContext('2d');y.imageSmoothingQuality='high';y.drawImage(k,0,0,TW/3,TH/3);const o=mk(TW/2,TH/2),z=o.getContext('2d');z.imageSmoothingQuality='high';z.drawImage(b,0,0,TW/2,TH/2);
    // darker toward the top and bottom, the way a lit floor lights a crowd
    const d=z.createLinearGradient(0,0,0,TH/2);d.addColorStop(0,'rgba(2,4,10,.86)');d.addColorStop(.45,'rgba(3,6,16,.56)');d.addColorStop(1,'rgba(3,6,16,.66)');z.fillStyle=d;z.fillRect(0,0,TW/2,TH/2);return o})};im.src=new URL('../assets3d/crowd.webp',import.meta.url).href}
 const flashes=[];
 const drawBg=t=>{c.fillStyle='#05070f';c.fillRect(0,0,W,H);
  if(TILE){hype=Math.max(0,hype-.006);const w=H*TW/TH,off=((camX()*U*.16)%w+w)%w;for(const [k,al] of [[0,1],[1,Math.min(1,hype*1.6)]]){if(al<=0)continue;c.globalAlpha=al;for(let x0=-off;x0<W;x0+=w)c.drawImage(TILE[k],x0,0,w+1,H)}c.globalAlpha=1}
  // phones flashing in the stands
  if(Math.random()<.10+hype*.5)flashes.push({x:rand(0,W),y:rand(H*.2,H*.95),l:1});for(let i=flashes.length-1;i>=0;i--){const f=flashes[i];f.l-=.14;if(f.l<=0){flashes.splice(i,1);continue}const r=U*.32*f.l,g=c.createRadialGradient(f.x,f.y,0,f.x,f.y,r);g.addColorStop(0,`rgba(255,255,255,${.9*f.l})`);g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(f.x-r,f.y-r,r*2,r*2)}
  // banks of lights under the roof
  for(let i=-1;i<W/(U*3.2)+1;i++){const lx=(i+.5)*U*3.2-((camX()*U*.07)%(U*3.2)),ly=U*.55;const g=c.createRadialGradient(lx,ly,0,lx,ly,U*2.6);g.addColorStop(0,'rgba(255,246,225,.30)');g.addColorStop(.3,'rgba(255,246,225,.09)');g.addColorStop(1,'rgba(255,246,225,0)');c.fillStyle=g;c.fillRect(lx-U*2.6,0,U*5.2,U*3.2);c.fillStyle='#fffaf0';for(let k=-2;k<=2;k++)c.fillRect(lx+k*U*.2-U*.075,ly-U*.05,U*.15,U*.1)}
  // the ribbon board on the front of the upper deck
  const ry=H*.125,rh=U*.36;c.fillStyle='#05080f';c.fillRect(0,ry,W,rh);c.save();c.beginPath();c.rect(0,ry,W,rh);c.clip();c.font=`800 italic ${rh*.7}px "Barlow Condensed",Impact,sans-serif`;c.textAlign='left';c.fillStyle='rgba(226,232,240,.85)';c.textBaseline='middle';const txt='BFS   ·   FLAPPY DUNK   ·   ',tw=c.measureText(txt).width;
  for(let k=-1;k<W/tw+2;k++)c.fillText(txt,k*tw-((t*40)%tw),ry+rh/2);c.restore();c.textBaseline='alphabetic'};
 // a steel rim with a woven net: twelve cords that cross into diamonds, the back half drawn behind the ball and the front half over it
 const drawHoop=(h,front)=>{const cx=PX(h.x),cy=PY(h.y),rw=RIM*U,rh=rw*.30,N=12,R=5,sw=h.sw,nd=U*1.02*(1+sw*.22),tube=U*.095;
  const pt=(i,k)=>{const a=(i+(k%2)*.5)/N*Math.PI*2,v=k/R,w=rw*lerp(.97,.52,Math.pow(v,.75))*(1+Math.sin(sw*16-v*5)*sw*.16);return [cx+Math.cos(a)*w+Math.sin(sw*13+v*3)*sw*U*.07*v,cy+Math.sin(a)*w*.30+nd*v,Math.sin(a)]};
  c.lineCap='round';for(const [col,lw] of [['rgba(20,24,34,.45)',U*.052],['#e9edf2',U*.032]]){c.lineWidth=Math.max(1,lw);c.strokeStyle=col;c.globalAlpha=front?1:.62;c.beginPath();
   for(let k=0;k<R;k++)for(let i=0;i<N;i++){const a=pt(i,k);for(const q of k%2?[i,i+1]:[i,i-1]){const b=pt(q,k+1);if((a[2]+b[2]>0)!==front)continue;c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1])}}c.stroke()}c.globalAlpha=1;
  const arc=(off,col,lw)=>{c.strokeStyle=col;c.lineWidth=lw;c.beginPath();c.ellipse(cx,cy+off,rw,rh,0,front?0:Math.PI,front?Math.PI:2*Math.PI);c.stroke()};
  const g=c.createLinearGradient(cx-rw,0,cx+rw,0);g.addColorStop(0,'#8f2f0a');g.addColorStop(.28,'#f0641c');g.addColorStop(.5,'#d9500f');g.addColorStop(1,'#7c2808');
  arc(tube*.25,'rgba(30,8,0,.8)',tube*1.35);arc(0,front?g:'#8a2f0c',tube);if(front){const s_=c.createLinearGradient(cx-rw,0,cx+rw,0);s_.addColorStop(0,'rgba(255,220,190,0)');s_.addColorStop(.32,'rgba(255,232,210,.95)');s_.addColorStop(.6,'rgba(255,220,190,.25)');s_.addColorStop(1,'rgba(255,220,190,0)');arc(-tube*.24,s_,tube*.22);
   if(!h.done){c.fillStyle='rgba(255,255,255,.30)';c.beginPath();c.moveTo(cx,cy-rh-U*.55);c.lineTo(cx-U*.17,cy-rh-U*.8);c.lineTo(cx+U*.17,cy-rh-U*.8);c.fill()}}};
 // the ball, worked out point by point once: pebbled leather and sunken seams (turned as it spins), and the light on it (which stays put)
 const BS=220,skin=mk(BS,BS),light=mk(BS,BS);{const x=skin.getContext('2d'),z=light.getContext('2d'),D=x.createImageData(BS,BS),E=z.createImageData(BS,BS),L=[-.42,.66,.62];
  const seam=(X,Y,Z)=>{const d=Math.min(Math.abs(X),Math.abs(Y),Math.abs(Math.hypot(X-1.22,Y*1.0)-.86)*.9,Math.abs(Math.hypot(X+1.22,Y*1.0)-.86)*.9);return clamp((d-.020)/.022,0,1)};
  for(let j=0;j<BS;j++)for(let i=0;i<BS;i++){const X=(i+.5)/BS*2-1,Y=1-(j+.5)/BS*2,r2=X*X+Y*Y,q=(j*BS+i)*4;if(r2>1.02)continue;const Z=Math.sqrt(Math.max(0,1-r2)),al=clamp((1-Math.sqrt(r2))*BS*.5,0,1)*255,sm=seam(X,Y,Z),pb=.86+.14*Math.sin(X*92+Math.sin(Y*31)*1.3)*Math.sin(Y*92+Math.sin(X*27)*1.3)+(Math.random()-.5)*.08;
   const col=[196,92,38].map((v,k)=>lerp([26,18,14][k],v*pb,sm));for(let k=0;k<3;k++)D.data[q+k]=col[k];D.data[q+3]=al;
   const df=Math.max(0,X*L[0]+Y*L[1]+Z*L[2]),hx=L[0],hy=L[1],hz=L[2]+1,hl=Math.hypot(hx,hy,hz),sp=Math.pow(Math.max(0,(X*hx+Y*hy+Z*hz)/hl),34)*.42,rim=Math.pow(1-Z,3)*.28*clamp(.4+Y,0,1),sh=clamp(1-(.20+df*1.02),0,1),hi=sp+rim;
   if(hi>sh*.6){E.data[q]=255;E.data[q+1]=244;E.data[q+2]=228;E.data[q+3]=clamp(hi-sh*.6,0,1)*al}else{E.data[q]=8;E.data[q+1]=5;E.data[q+2]=10;E.data[q+3]=clamp(sh*.88-hi,0,1)*al}}
  x.putImageData(D,0,0);z.putImageData(E,0,0)}
 const drawBall=t=>{const bx=PX(x),by=PY(y),r=BR*U;
  if(streak>=3&&!dead){for(let i=0;i<3;i++)parts.push({x:x-.15,y:y+rand(-.1,.1),vx:-rand(.5,2),vy:rand(-.4,.6),l:rand(.2,.45),c:['#ff7a18','#facc15','#ef4444'][i],r:rand(.12,.22)})}
  // wings: layered feathers that open on the way down and beat on each tap
  const fl=Math.max(0,1-flapT*4),wa=lerp(-.25,.95,fl);
  const wing=far=>{c.save();c.translate(bx-r*(far?-.05:.25),by-r*.25);c.rotate(far?wa*.8+.12:wa);c.scale(far?.82:1,far?.82:1);for(let k=5;k>=0;k--){const L=r*(1.15+k*.20),a=Math.PI+.62-k*.20;c.save();c.rotate(a);const g=c.createLinearGradient(0,0,L,0);g.addColorStop(0,far?'#aab4c4':'#f8fafc');g.addColorStop(.7,far?'#8f9bb0':'#dbe2ec');g.addColorStop(1,far?'#76839a':'#b3bfd0');c.fillStyle=g;c.beginPath();c.moveTo(0,-r*.05);c.bezierCurveTo(L*.4,-r*.20,L*.85,-r*.17,L,0);c.bezierCurveTo(L*.8,r*.13,L*.4,r*.14,0,r*.07);c.fill();c.strokeStyle='rgba(70,84,110,.35)';c.lineWidth=Math.max(.6,r*.025);c.beginPath();c.moveTo(0,0);c.lineTo(L*.92,0);c.stroke();c.restore()}c.restore()};
  wing(true);c.save();c.translate(bx,by);c.rotate(rot);c.drawImage(skin,-r,-r,r*2,r*2);c.restore();c.drawImage(light,bx-r,by-r,r*2,r*2);wing(false)};
 S.state=()=>({x,y,vy,spd,vxo,T,RIM,score,swishes,streak,dead,phase,hoops:hoops.filter(h=>!h.done).slice(0,3)});S.place=(X,Y,VY)=>{x=X;y=Y;vy=VY;vxo=0;phase='play'};   // (read by the test scripts)
 const phys=(dt,t)=>{vy-=G*dt;const py=y;y+=vy*dt;x+=(spd+vxo)*dt;vxo*=Math.exp(-dt*1.6);spd=Math.min(VMAX,spd+dt*.03);rot+=dt*(spd+vxo)*1.2;
   if(y>CEIL){y=CEIL;vy=Math.min(vy,0)}
   for(const h of hoops){if(h.mov)h.y=h.y0+Math.sin(t*1.3+h.ph)*h.mov;h.sw=Math.max(0,h.sw-dt*1.2);
    const dx=x-h.x,dy=y-h.y;
    // the two ends of the rim: the ball bounces off them
    // the two ends of the rim are solid: the ball bounces off them like a real ball off a real rim (the whole velocity is reflected,
    // with some energy lost), so a ball that catches the back rim kicks back over the hoop and can drop in, and one that clips the
    // front rim can pop up and fall through. Nothing random: the same touch gives the same bounce.
    for(const ex of [-RIM,RIM]){const ddx=x-(h.x+ex),ddy=y-h.y,dd=Math.hypot(ddx,ddy),R0=BR+.07;if(dd<R0&&dd>1e-6){const nx=ddx/dd,ny=ddy/dd,vx=spd+vxo,vn=vx*nx+vy*ny;
      if(vn<0){const e=.58,tx=-ny,ty=nx,vt=vx*tx+vy*ty;const nvx=(-e*vn)*nx+.92*vt*tx,nvy=(-e*vn)*ny+.92*vt*ty;vxo=nvx-spd;vy=nvy;if(!h.touched||Math.abs(vn)>1.2)SND.rim()}
      x=h.x+ex+nx*R0;y=h.y+ny*R0;h.touched=true}}
    if(!h.done&&py>h.y&&y<=h.y&&Math.abs(dx)<RIM-BR*.55){h.done=true;h.scored=true;const sw=!h.touched;h.sw=1;const fire=sw&&streak>=2;score+=sw?(fire?3:2):1;if(sw){swishes++;streak++}else streak=0;
     S.combo(streak,streak>=3?'🔥':1);hype=Math.max(hype,sw?1:.5);S.haptic(sw?[15,20,30]:12);pops.push({x:h.x,y:h.y+1,t:0,s:sw?(fire?'+3':'+2'):'+1'});burst(h.x,h.y,sw?26:12,sw?['#facc15','#ffffff','#22d3ee']:['#fdba74','#ffffff']);
     SND.swish();if(sw&&streak>=3)SND.cheer(.5);S.call(sw?(streak>=3?'ON FIRE!':'SWISH!'):'BUCKET','good',sw?(fire?'+3 on fire':'+2'):'+1');tick()}
    if(!h.done&&dx>RIM+BR){h.done=true;die('Missed the hoop')}}
   if(y<-BR*1.5)die('Fell off the screen')
   while(hoops.length&&hoops[0].x<camX()-3){const h=hoops.shift();if(h.scored)gone++}while(nextX<x+W/U+8)addHoop()};
 S.onFrame=(dt,t)=>{dt=Math.min(dt,.05);flapT+=dt;T=t;
  // the physics runs in small fixed steps (at most 12 ms), so a slow frame can't let the ball skip through a rim
  if(phase==='play'&&!dead){const k=Math.max(1,Math.ceil(dt/.012));for(let i=0;i<k&&!dead;i++)phys(dt/k,t)}
  if(phase==='ready'){y=5+Math.sin(t*3)*.25;rot+=dt*.6}
  if(dead){deadT+=dt;vy-=G*dt;y=Math.max(-3,y+vy*dt)}   // it just drops away
  parts.forEach(p=>{p.l-=dt;p.vy-=8*dt;p.x+=p.vx*dt;p.y+=p.vy*dt});for(let i=parts.length-1;i>=0;i--)if(parts[i].l<=0)parts.splice(i,1);
  // draw: back of each rim and its net, the ball, then the front of each rim over it
  c.setTransform(DPR,0,0,DPR,0,0);drawBg(t);
  for(const h of hoops)if(PX(h.x)>-U*3&&PX(h.x)<W+U*3)drawHoop(h,false);
  for(const p of parts){c.globalAlpha=clamp(p.l*2,0,1);c.fillStyle=p.c;c.beginPath();c.arc(PX(p.x),PY(p.y),p.r*U,0,7);c.fill()}c.globalAlpha=1;
  drawBall(t);
  for(const h of hoops)if(PX(h.x)>-U*3&&PX(h.x)<W+U*3)drawHoop(h,true);
  for(let i=pops.length-1;i>=0;i--){const p=pops[i];p.t+=dt;if(p.t>1){pops.splice(i,1);continue}c.globalAlpha=1-p.t;c.font=`900 italic ${U*.8}px "Barlow Condensed",Impact,sans-serif`;c.textAlign='center';c.fillStyle='#4ade80';c.fillText(p.s,PX(p.x),PY(p.y+p.t*1.2))}c.globalAlpha=1;
  c.font=`900 italic ${U*1.4}px "Barlow Condensed",Impact,sans-serif`;c.textAlign='center';c.fillStyle='rgba(255,255,255,.92)';c.fillText(String(score),W/2,U*2.1)};
 return {stop:()=>S.stop()}}
