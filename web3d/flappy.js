// Flappy Dunk (2D, like the original): tap to bounce the ball up and drop it through each hoop from above. Clip the rim and it
// bounces off; miss a hoop, or hit the floor, and the run is over. A clean swish is worth double, three in a row sets the ball on
// fire. Hoops are evenly spaced (about a second and a half apart) and each one is always within reach of the last: never more than
// a couple of taps higher or a short fall lower. At higher levels the game is faster, the rims are narrower and hoops move.
// Drawn on a 2D canvas (crisp on every phone); the menus, sounds, streaks and records come from the 3D core like the other games.
import {stage,lvD,SND,clamp,lerp,rand} from './core.js';
const VIEW=10;            // the screen is 10 units tall
const G=24,FLAP=7.6,BR=.34,FLOOR=1.1,CEIL=VIEW-.35;
export async function start(el,done,hud){
 const S=await stage(el,{bg:'#05060f',bloom:0});S.renderer.domElement.style.display='none';
 const cv=document.createElement('canvas');cv.className='a3c2d';cv.style.cssText='position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
 S.ui.parentNode.insertBefore(cv,S.ui);const c=cv.getContext('2d');
 let W=0,H=0,DPR=1,U=1;const fit=()=>{const r=cv.getBoundingClientRect();DPR=Math.min(2,devicePixelRatio||1);W=r.width;H=r.height;cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);U=H/VIEW};
 fit();new ResizeObserver(fit).observe(cv);
 const LV=await S.intro({id:'fd',sport:'Arcade',title:'Flappy Dunk',how:['Tap to bounce the ball up, then drop it through each hoop from above.','Clip the rim and it bounces off. Fly past a hoop without scoring, or hit the floor, and the run is over.','A clean swish is worth double (triple once you are on fire); three in a row and you are on fire. Faster, narrower and moving hoops at higher levels.']}),D=lvD(LV);
 const RIM=.82-D*.2,SPD0=4.1+D*1.1,GAP=6.4-D*.4;          // rim half-width, scroll speed, distance between hoops (units)
 let x=0,y=5,vy=0,score=0,swishes=0,streak=0,phase='ready',dead=false,spd=SPD0,deadT=0,rot=0,flapT=9;
 const hoops=[],parts=[],pops=[];let nextX=7,lastY=5;
 const addHoop=()=>{const lo=Math.max(FLOOR+1.6,lastY-2.0),hi=Math.min(CEIL-1.6,lastY+1.8);const hy=rand(lo,hi);lastY=hy;
  hoops.push({x:nextX,y0:hy,y:hy,ph:rand(0,6),mov:hoops.length>3&&Math.random()<D*.85?rand(.4,.8+D*.6):0,done:false,touched:false,sw:0});nextX+=GAP*rand(.95,1.08)};
 for(let i=0;i<6;i++)addHoop();
 const tick=()=>{hud(`${score} pts · ${swishes} swish${swishes===1?'':'es'}`);S.bug(`FLAPPY DUNK · ${['ROOKIE','PRO','ALL-STAR','MVP','LEGEND'][LV-1]}`,`${score}`)};tick();S.tip('Tap to flap');
 let vxo=0;   // the ball's own sideways speed on top of the scroll (from bouncing off a rim); it fades back to 0
 const flap=()=>{if(dead)return;if(phase==='ready'){phase='play';S.tip('')}vy=FLAP;flapT=0;SND.tone(520,.05,.07,'triangle',760)};
 cv.addEventListener('pointerdown',e=>{e.preventDefault();flap()});S.onKey=flap;
 const burst=(px,py,n,cols,sp=5)=>{for(let i=0;i<n;i++){const a=rand(0,Math.PI*2),v=rand(1,sp);parts.push({x:px,y:py,vx:Math.cos(a)*v,vy:Math.sin(a)*v+2,l:rand(.5,1),c:cols[i%cols.length],r:rand(.05,.12)})}};
 const die=why=>{if(dead)return;dead=true;deadT=0;S.haptic(120);SND.groan();S.call('GAME OVER','bad',why);
  setTimeout(()=>{const sc=Math.min(100,score*3);S.stop();done(S.pay(LV,sc),`${score} points from ${hoops.filter(h=>h.scored).length+gone} hoops (${swishes} swishes) in Flappy Dunk.`+S.record('fd',LV,sc))},1500)};
 let gone=0;
 // ---- drawing helpers (world units -> pixels; the ball sits a third of the way across the screen)
 const camX=()=>x-W/U*.32,PX=wx=>(wx-camX())*U,PY=wy=>H-wy*U;
 const crowd=[];for(let i=0;i<260;i++)crowd.push({x:rand(0,1),y:rand(0,1),c:`hsl(${rand(0,360)},${rand(20,60)}%,${rand(18,40)}%)`,f:rand(0,1)});
 const drawBg=t=>{const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,'#0b1430');g.addColorStop(.55,'#131a3a');g.addColorStop(1,'#1c1030');c.fillStyle=g;c.fillRect(0,0,W,H);
  // arena lights
  for(let i=0;i<8;i++){const lx=((i*W/4-camX()*U*.08)%(W*2)+W*2)%(W*2)-W*.5;const lg=c.createRadialGradient(lx,H*.06,0,lx,H*.06,H*.4);lg.addColorStop(0,'rgba(255,248,220,.22)');lg.addColorStop(1,'rgba(255,248,220,0)');c.fillStyle=lg;c.fillRect(lx-H*.4,0,H*.8,H*.5)}
  // the crowd, a slow parallax band with camera flashes
  const band=H*.34,by=H*.2,off=(camX()*U*.15)%W;
  for(const p of crowd){const px=((p.x*W*1.5-off)%(W*1.5)+W*1.5)%(W*1.5)-W*.25,py=by+p.y*band;c.fillStyle=p.c;c.beginPath();c.arc(px,py,U*.11,0,7);c.fill();
   if(Math.sin(t*3+p.f*40)>.995){c.fillStyle='rgba(255,255,255,.9)';c.beginPath();c.arc(px,py,U*.08,0,7);c.fill()}}
  // a scrolling ribbon board
  const ry=by+band+U*.15,rh=U*.45;const rg=c.createLinearGradient(0,0,W,0);rg.addColorStop(0,'#22d3ee');rg.addColorStop(.5,'#ff4fd8');rg.addColorStop(1,'#22d3ee');c.fillStyle='#030712';c.fillRect(0,ry,W,rh);
  c.save();c.beginPath();c.rect(0,ry,W,rh);c.clip();c.font=`900 italic ${rh*.75}px "Barlow Condensed",Impact,sans-serif`;c.fillStyle=rg;c.textBaseline='middle';const txt='BFS · FLAPPY DUNK · ';const tw=c.measureText(txt).width;
  for(let k=-1;k<W/tw+2;k++)c.fillText(txt,k*tw-((t*60)%tw),ry+rh/2);c.restore();
  // the court
  const fy=PY(FLOOR);const fg=c.createLinearGradient(0,fy,0,H);fg.addColorStop(0,'#c98a4b');fg.addColorStop(1,'#8a5527');c.fillStyle=fg;c.fillRect(0,fy,W,H-fy);
  c.fillStyle='rgba(0,0,0,.12)';for(let k=0;k<W/(U*.6)+2;k++){const px=k*U*.6-(camX()*U%(U*.6));c.fillRect(px,fy,1.5,H-fy)}
  c.fillStyle='rgba(29,78,216,.85)';c.fillRect(0,fy+(H-fy)*.45,W,(H-fy)*.55);c.fillStyle='rgba(255,255,255,.85)';c.fillRect(0,fy+(H-fy)*.45,W,2)};
 const drawHoop=(h,front)=>{const cx=PX(h.x),cy=PY(h.y),rw=RIM*U,rh=rw*.32;
  if(!front){// the net hangs from the back of the rim
   const sw=h.sw;c.strokeStyle='rgba(241,245,249,.85)';c.lineWidth=Math.max(1,U*.035);const nd=U*1.05,bw=rw*.55;
   for(let i=0;i<=6;i++){const u=i/6,x0=cx-rw+2*rw*u,x1=cx-bw+2*bw*u+Math.sin(sw*20+i)*sw*U*.15;c.beginPath();c.moveTo(x0,cy);c.lineTo(x1,cy+nd*(1+sw*.25));c.stroke()}
   for(let k=1;k<=3;k++){const v=k/3,w_=lerp(rw,bw,v);c.beginPath();c.moveTo(cx-w_,cy+nd*v*(1+sw*.25));c.lineTo(cx+w_,cy+nd*v*(1+sw*.25));c.stroke()}
   c.strokeStyle='#b4410c';c.lineWidth=U*.11;c.beginPath();c.ellipse(cx,cy,rw,rh,0,Math.PI,2*Math.PI);c.stroke()}
  else{c.strokeStyle='#f97316';c.lineWidth=U*.13;c.beginPath();c.ellipse(cx,cy,rw,rh,0,0,Math.PI);c.stroke();
   c.strokeStyle='rgba(255,220,180,.6)';c.lineWidth=U*.03;c.beginPath();c.ellipse(cx,cy-U*.02,rw,rh,0,.2,Math.PI-.2);c.stroke();
   if(!h.done){c.fillStyle='rgba(255,255,255,.18)';c.beginPath();c.moveTo(cx,cy-rh-U*.55);c.lineTo(cx-U*.2,cy-rh-U*.85);c.lineTo(cx+U*.2,cy-rh-U*.85);c.fill()}}};
 const drawBall=t=>{const bx=PX(x),by=PY(y),r=BR*U;
  if(streak>=3&&!dead){for(let i=0;i<3;i++)parts.push({x:x-.15,y:y+rand(-.1,.1),vx:-rand(.5,2),vy:rand(-.4,.6),l:rand(.2,.45),c:['#ff7a18','#facc15','#ef4444'][i],r:rand(.12,.22)})}
  // wings
  const fl=Math.max(0,1-flapT*4),wa=lerp(-.25,.9,fl);c.fillStyle='rgba(255,255,255,.95)';
  for(const s of [-1,1]){c.save();c.translate(bx-r*.15,by-r*.1);c.rotate(s<0?-wa:-wa*.7);c.scale(1,s<0?1:.75);c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-r*1.3,-r*1.2,-r*1.9,-r*.2);c.quadraticCurveTo(-r*1.2,-r*.05,0,0);c.fill();c.restore()}
  const g=c.createRadialGradient(bx-r*.35,by-r*.4,r*.1,bx,by,r);g.addColorStop(0,'#fdba74');g.addColorStop(.55,'#ea6a1f');g.addColorStop(1,'#9a3412');c.fillStyle=g;c.beginPath();c.arc(bx,by,r,0,7);c.fill();
  c.save();c.translate(bx,by);c.rotate(rot);c.strokeStyle='rgba(20,10,5,.85)';c.lineWidth=Math.max(1.2,r*.09);c.beginPath();c.moveTo(-r,0);c.lineTo(r,0);c.moveTo(0,-r);c.lineTo(0,r);c.stroke();
  c.beginPath();c.arc(-r*1.15,0,r*.75,-.75,.75);c.stroke();c.beginPath();c.arc(r*1.15,0,r*.75,Math.PI-.75,Math.PI+.75);c.stroke();c.restore();
  c.fillStyle='rgba(0,0,0,.25)';c.beginPath();c.ellipse(bx,PY(FLOOR)+U*.06,r*clamp(1.2-(y-FLOOR)*.08,.3,1.1),r*.18,0,0,7);c.fill()};
 S.state=()=>({x,y,vy,score,swishes,streak,dead,phase,next:hoops.find(h=>!h.done)});S.place=(X,Y,VY)=>{x=X;y=Y;vy=VY;vxo=0;phase='play'};   // (read by the test scripts)
 const phys=(dt,t)=>{vy-=G*dt;const py=y;y+=vy*dt;x+=(spd+vxo)*dt;vxo*=Math.exp(-dt*1.6);spd+=dt*.03;rot+=dt*(spd+vxo)*1.2;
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
     S.combo(streak,streak>=3?'🔥':1);S.haptic(sw?[15,20,30]:12);pops.push({x:h.x,y:h.y+1,t:0,s:sw?(fire?'+3':'+2'):'+1'});burst(h.x,h.y,sw?26:12,sw?['#facc15','#ffffff','#22d3ee']:['#fdba74','#ffffff']);
     SND.swish();if(sw&&streak>=3)SND.cheer(.5);S.call(sw?(streak>=3?'ON FIRE!':'SWISH!'):'BUCKET','good',sw?(fire?'+3 on fire':'+2'):'+1');tick()}
    if(!h.done&&dx>RIM+BR){h.done=true;die('Missed the hoop')}}
   if(y<FLOOR+BR){y=FLOOR+BR;die('Hit the floor')}
   while(hoops.length&&hoops[0].x<camX()-3){const h=hoops.shift();if(h.scored)gone++}while(nextX<x+W/U+8)addHoop()};
 S.onFrame=(dt,t)=>{dt=Math.min(dt,.05);flapT+=dt;
  if(window.__bfs3dAuto&&!dead){const h=hoops.find(h=>!h.done);if(h&&y<h.y+1.1+Math.max(0,(h.x-x))*.25&&vy<1)flap();else if(phase==='ready')flap()}   // test hook
  // the physics runs in small fixed steps (at most 12 ms), so a slow frame can't let the ball skip through a rim
  if(phase==='play'&&!dead){const k=Math.max(1,Math.ceil(dt/.012));for(let i=0;i<k&&!dead;i++)phys(dt/k,t)}
  if(phase==='ready'){y=5+Math.sin(t*3)*.25;rot+=dt*2}
  if(dead){deadT+=dt;vy-=G*dt;y=Math.max(FLOOR+BR,y+vy*dt);if(y<=FLOOR+BR)vy=Math.abs(vy)*.45}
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
