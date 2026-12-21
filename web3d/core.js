// BFS 3D: the engine under the arcade games (three.js r160, vendored). One stage per game: a renderer with filmic tone
// mapping, soft shadows, image-based lighting and bloom; touch and mouse input as swipes; a broadcast-style score bug, big
// calls and tips; sound made on the fly with WebAudio; rigged athletes posed by pointing each body segment where it should go;
// uniforms, helmets and faces worn on the skeleton; instanced crowds; levels and personal bests kept on the device.
// Quality steps down by itself on a device that can't keep up, so phones stay smooth.
import * as THREE from 'three';
import {GLTFLoader} from '../vendor/three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from '../vendor/three/examples/jsm/utils/SkeletonUtils.js';
import {EffectComposer} from '../vendor/three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from '../vendor/three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from '../vendor/three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {OutputPass} from '../vendor/three/examples/jsm/postprocessing/OutputPass.js';
import {RoomEnvironment} from '../vendor/three/examples/jsm/environments/RoomEnvironment.js';
export {THREE};

export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const lerp=(a,b,t)=>a+(b-a)*t;
export const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
export const rand=(a,b)=>a+Math.random()*(b-a);

// ------------------------------------------------------------------ textures drawn on a canvas
export function canvasTex(w,h,draw,o={}){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');draw(x,w,h);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
 if(o.repeat){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(o.repeat[0],o.repeat[1])}return t}
export function noise(c,w,h,a=.05,n=4000,rgb='255,255,255'){for(let i=0;i<n;i++){c.fillStyle=`rgba(${rgb},${Math.random()*a})`;const s=Math.random()*2+.5;c.fillRect(Math.random()*w,Math.random()*h,s,s)}}

// ------------------------------------------------------------------ sound, made on the fly (no files)
let AC=null,MUTE=false;try{MUTE=localStorage.getItem('bfs3dmute')==='1'}catch(e){}
const ac=()=>{if(!AC){try{AC=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}}if(AC&&AC.state==='suspended')AC.resume();return AC};
function env(g,t0,a,d,v){g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(v,t0+a);g.gain.exponentialRampToValueAtTime(.0001,t0+a+d)}
function tone(f,d=.15,v=.2,type='sine',f2){const A=ac();if(!A||MUTE)return;const o=A.createOscillator(),g=A.createGain(),t=A.currentTime;o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);env(g,t,.005,d,v);o.connect(g).connect(A.destination);o.start(t);o.stop(t+d+.05)}
function hiss(d=.4,v=.2,lo=400,hi=3000,a=.02){const A=ac();if(!A||MUTE)return;const n=Math.floor(A.sampleRate*(d+a)),b=A.createBuffer(1,n,A.sampleRate),x=b.getChannelData(0);for(let i=0;i<n;i++)x[i]=Math.random()*2-1;
 const s=A.createBufferSource();s.buffer=b;const f=A.createBiquadFilter();f.type='bandpass';f.frequency.value=(lo+hi)/2;f.Q.value=(lo+hi)/2/(hi-lo);const g=A.createGain(),t=A.currentTime;env(g,t,a,d,v);s.connect(f).connect(g).connect(A.destination);s.start(t)}
export const SND={init:ac,tone,
 cheer:(x=1)=>{hiss(1.6*x+.4,.16*x,500,2600,.25);setTimeout(()=>hiss(1.2*x,.1*x,900,4000,.2),200)},
 groan:()=>{hiss(.9,.08,200,900,.15);tone(160,.6,.05,'sawtooth',110)},
 thud:()=>{tone(90,.18,.35,'sine',45);hiss(.06,.15,100,800,.002)},
 swish:()=>hiss(.22,.12,2000,7000,.01),
 rim:()=>{tone(520,.25,.12,'triangle',480);tone(780,.2,.06,'triangle')},
 kick:()=>{tone(120,.12,.4,'sine',60);hiss(.05,.2,800,4000,.001)},
 crack:()=>{hiss(.08,.5,1500,8000,.001);tone(900,.05,.2,'square',400)},
 whistle:()=>{tone(2600,.35,.08,'sine',2500);setTimeout(()=>tone(2600,.25,.07),380)},
 horn:()=>{tone(220,1.1,.12,'sawtooth');tone(277,1.1,.08,'sawtooth');tone(330,1.1,.06,'sawtooth')},
 post:()=>{tone(1250,.5,.16,'triangle',1180);tone(2400,.3,.05,'sine')}};

// ------------------------------------------------------------------ levels and bests (kept on this device)
export const LEVELS=['Rookie','Pro','All-Star','MVP','Legend'];
// every level is open from the start; a harder level pays more of its score in BFS points (Legend pays all of it)
export const PAY=[.6,.7,.8,.9,1];
export const lvD=lv=>(clamp(lv,1,5)-1)/4;            // 0 at Rookie, 1 at Legend
export function career(id){let c=null;try{c=JSON.parse(localStorage.getItem('bfs3d_'+id))}catch(e){}c=c&&typeof c==='object'?c:{};c.top=clamp(+c.top||1,1,5);c.best=c.best||{};c.plays=+c.plays||0;return c}

// ------------------------------------------------------------------ the stage
export async function stage(el,opt={}){
 const wrap=document.createElement('div');wrap.className='a3wrap';el.innerHTML='';el.appendChild(wrap);
 const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=opt.exposure||1;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;wrap.appendChild(renderer.domElement);
 const scene=new THREE.Scene();scene.background=new THREE.Color(opt.bg||'#05070f');
 const pm=new THREE.PMREMGenerator(renderer);scene.environment=pm.fromScene(new RoomEnvironment(renderer),.04).texture;
 const camera=new THREE.PerspectiveCamera(opt.fov||50,1,.05,600);const S0={fov:opt.fov||50,hfov:opt.hfov||0};  // hfov: the narrowest side-to-side view, so portrait phones still see the target
 const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));
 const bloom=new UnrealBloomPass(new THREE.Vector2(256,256),opt.bloom??.3,.4,2.4);   // only real highlights bloom (lamps, glints, sun on chrome), never lit skin, white shorts or shoes
 composer.addPass(bloom);composer.addPass(new OutputPass());
 const ui=document.createElement('div');ui.className='a3ui';ui.innerHTML=`<div class="a3bug"><b></b><span></span></div><div class="a3call"><b></b><small></small></div><div class="a3tip"></div><button class="a3snd" type="button" aria-label="Sound">${MUTE?'🔇':'🔊'}</button>`;wrap.appendChild(ui);
 const low=/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
 const fit=()=>{const w=wrap.clientWidth||el.clientWidth||360,h=wrap.clientHeight||el.clientHeight||640;renderer.setSize(w,h,false);composer.setSize(w,h);
  camera.aspect=w/h;camera.fov=baseFov();camera.updateProjectionMatrix()};
 const baseFov=()=>S0.hfov?Math.max(S0.fov,2*Math.atan(Math.tan(S0.hfov*Math.PI/360)/camera.aspect)*180/Math.PI):S0.fov;
 const ro=new ResizeObserver(fit);ro.observe(wrap);
 const S={scene,camera,renderer,ui,t:0,alive:true,onFrame:null,onDown:null,onMove:null,onUp:null,onKey:null,
  bug(l,r){ui.querySelector('.a3bug b').textContent=l||'';ui.querySelector('.a3bug span').textContent=r||''},
  call(big,cls='',sub=''){const c=ui.querySelector('.a3call');c.className='a3call show '+cls;c.querySelector('b').textContent=big;c.querySelector('small').textContent=sub;clearTimeout(c._t);c._t=setTimeout(()=>c.classList.remove('show'),1600)},
  tip(t){const e=ui.querySelector('.a3tip');e.textContent=t||'';e.classList.toggle('show',!!t)},
  slowmo(k,d){tsc=k;slowUntil=S.t+d*k},
  // a power bar that sweeps up and back while you hold: let go inside the green. zones: [[from,to,'green'|'amber'],...]
  power(o={}){const el=document.createElement('div');el.className='a3pow';el.innerHTML='<div class="tr"></div><i class="f"></i><span></span>';ui.appendChild(el);let on=false,t0=0,val=0;
   const P={period:o.period||1.4,label:o.label||'POWER',
    zones(z){el.querySelectorAll('.zn').forEach(x=>x.remove());const tr=el.querySelector('.tr');for(const [a,b,k] of z){const d=document.createElement('b');d.className='zn '+(k||'green');d.style.left=(a*100)+'%';d.style.width=((b-a)*100)+'%';tr.appendChild(d)}},
    start(){on=true;t0=S.t;val=0;el.classList.add('show');el.querySelector('span').textContent=P.label},
    stop(){on=false;el.classList.remove('show');return val},get on(){return on},get value(){return val},
    tick(){if(!on)return;const u=((S.t-t0)/P.period)%2;val=u<1?u:2-u;el.querySelector('.f').style.left=(val*100)+'%'}};
   ticks.push(P);return P},
  shake(a){shk=Math.max(shk,a)},
  // phone vibration (ignored where unsupported, and when the sound is muted)
  haptic(p){try{if(!MUTE&&navigator.vibrate)navigator.vibrate(p)}catch(e){}},
  // the instant read on an action, the way 2K grades a release: big, quick, coloured by tier ('perfect'|'good'|'ok'|'bad')
  grade(text,tier='good',sub=''){let g=ui.querySelector('.a3grade');if(!g){g=document.createElement('div');g.className='a3grade';g.innerHTML='<b></b><small></small>';ui.appendChild(g)}
   g.className='a3grade '+tier;void g.offsetWidth;g.classList.add('show');g.querySelector('b').textContent=text;g.querySelector('small').textContent=sub||'';clearTimeout(g._t);g._t=setTimeout(()=>g.classList.remove("show"),1400);
   if(tier==='perfect')S.haptic([18,40,18]);else if(tier==='bad')S.haptic(60);else S.haptic(12)},
  // a floating "+12" that rises from a point in the world
  pop(text,pos,cls=''){const v=pos.clone().project(camera),r=renderer.domElement.getBoundingClientRect();const d=document.createElement('div');d.className='a3pop '+cls;d.textContent=text;
   d.style.left=((v.x+1)/2*r.width)+'px';d.style.top=((1-v.y)/2*r.height)+'px';ui.appendChild(d);setTimeout(()=>d.remove(),1200)},
  // a streak badge: "x2 · 4 IN A ROW"
  combo(n,mult){let c=ui.querySelector('.a3combo');if(!c){c=document.createElement('div');c.className='a3combo';ui.appendChild(c)}
   if(!n||n<2){c.classList.remove('show');return}c.innerHTML=`<b>x${mult}</b><span>${n} IN A ROW</span>`;c.classList.remove('bump');void c.offsetWidth;c.classList.add('show','bump')},
  // lives: hearts in the corner
  lives(n,max){let c=ui.querySelector('.a3lives');if(!c){c=document.createElement('div');c.className='a3lives';ui.appendChild(c)}c.innerHTML=Array.from({length:max},(_,i)=>`<i class="${i<n?'on':''}"></i>`).join('')},
  // a hold-to-charge meter (more control than a sweep): it fills while you hold, from empty to full in o.fill seconds, then keeps
  // creeping into the red; let go inside the green. Returns the value (0..1.15) when you let go. zones: [[from,to,'green'|'amber'|'red'],...] on a 0..1.15 scale
  charge(o={}){const el=document.createElement('div');el.className='a3pow a3chg';el.innerHTML='<div class="tr"></div><i class="f"></i><span></span>';ui.appendChild(el);let on=false,t0=0,val=0;const MX=1.15;
   const C={fill:o.fill||.9,label:o.label||'POWER',
    zones(z){el.querySelectorAll('.zn').forEach(x=>x.remove());const tr=el.querySelector('.tr');for(const [a,b,k] of z){const d=document.createElement('b');d.className='zn '+(k||'green');d.style.left=(a/MX*100)+'%';d.style.width=((b-a)/MX*100)+'%';tr.appendChild(d)}},
    show(){el.classList.add('show');el.querySelector('span').textContent=C.label;el.querySelector('.f').style.left='0%'},
    start(){on=true;t0=S.t;val=0;C.show()},
    stop(){on=false;const v=val;setTimeout(()=>el.classList.remove('show'),450);return v},hide(){on=false;el.classList.remove('show')},get on(){return on},get value(){return val},
    tick(){if(!on)return;const u=(S.t-t0)/C.fill;val=u<=1?1-Math.pow(1-u,1.6):Math.min(MX,1+(u-1)*.25);el.querySelector('.f').style.left=(val/MX*100)+'%'}};
   ticks.push(C);S.lastCharge=C;return C},
  // an accuracy meter (Madden-style): a needle sweeps back and forth across a bar; tap when it crosses the middle. o.speed is
  // sweeps per second, o.green the half-width of the centre band (0..1 of the half bar). Returns -1..1 (0 = dead centre) on stop();
  // if nobody taps before o.timeout seconds the needle is taken wherever it is (a late tap is still a tap).
  sweep(o={}){const el=document.createElement('div');el.className='a3pow a3swp';el.innerHTML='<div class="tr"><b class="zn green"></b><b class="zn amber l"></b><b class="zn amber r"></b><b class="mid"></b></div><i class="f"></i><span></span>';ui.appendChild(el);
   let on=false,t0=0,val=0;
   const W={speed:o.speed||1.3,green:o.green||.12,label:o.label||'ACCURACY',
    show(){const g=W.green;const z=el.querySelectorAll('.zn');z[0].style.left=(50-g*50)+'%';z[0].style.width=(g*100)+'%';z[1].style.left=(50-g*150)+'%';z[1].style.width=(g*50)+'%';z[2].style.left=(50+g*50)+'%';z[2].style.width=(g*50)+'%';
     el.querySelector('span').textContent=W.label;el.classList.add('show')},
    start(){on=true;t0=S.t;val=-1;W.show()},
    stop(){on=false;const v=val;setTimeout(()=>el.classList.remove('show'),500);return v},hide(){on=false;el.classList.remove('show')},get on(){return on},get value(){return val},get t0(){return t0},
    tick(){if(!on)return;const u=(S.t-t0)*W.speed;val=-Math.cos(u*Math.PI);el.querySelector('.f').style.left=((val+1)/2*100)+'%'}};
   ticks.push(W);S.lastSweep=W;return W},
  // framing a shot like a broadcast camera: behind the player (pts.p, his feet), looking toward the target (pts.t, a list of points
  // that must be in view), as close as it can get while his whole body stays clear of the score bar and the tips, and the
  // target stays in the upper part of the screen. o.side shifts it over his shoulder; o.h is the eye height range.
  frameShot(p,T,o={}){const cam=camera,fov0=baseFov();cam.fov=fov0;cam.updateProjectionMatrix();const h=wrap.clientHeight||640,top=1-2*70/h,bot=-1+2*(cam.aspect>1.1?Math.min(115,h*.17):Math.min(175,h*.25))/h;
   const tgt=T.reduce((a,b)=>a.clone().add(b),new THREE.Vector3()).multiplyScalar(1/T.length);const dir=p.clone().sub(tgt);dir.y=0;dir.normalize();const side=new THREE.Vector3(-dir.z,0,dir.x);
   const head=p.clone().add(new THREE.Vector3(0,1.95,0)),v=new THREE.Vector3();let best=null;
   // on a wide screen the player can stand off to one side (rule of thirds) so the camera gets closer
   const sides=cam.aspect>1.1?[o.side||0,(o.side||0)*1.8+.0001,(o.side||0)*2.6+.0001,(o.side||0)*3.4+.0001]:[o.side||0];
   // a wide screen is short: a slightly wider lens there beats standing far away (the player ends up bigger on screen)
   const fovs=cam.aspect>1.1?[fov0,fov0+8,fov0+16]:[fov0,fov0+6,fov0+12];
   // o.box [xmin,xmax,zmin,zmax]: where a camera can physically stand (never inside the stands or behind a wall, which shows
   // black); o.angs: swing the camera around the player (radians) when straight behind him would leave the box
   const angs=o.angs||[0],B=o.box,d0=dir.clone();S._box=B||null;
   for(const an of angs){dir.copy(d0).applyAxisAngle(_up,an);side.set(-dir.z,0,dir.x);
   for(const fv of fovs){cam.fov=fv;cam.updateProjectionMatrix();
   for(const sd of sides)for(let d=o.dmin||2.2;d<=(o.dmax||14);d+=.15)for(let hh=(o.hmin||1.5);hh<=(o.hmax||4.2);hh+=.2){
    cam.position.copy(p).addScaledVector(dir,d).addScaledVector(side,sd);cam.position.y=hh;
    if(B&&(cam.position.x<B[0]||cam.position.x>B[1]||cam.position.z<B[2]||cam.position.z>B[3]))continue;
    const look=p.clone().add(new THREE.Vector3(0,1.1,0)).lerp(tgt,o.look??.55).addScaledVector(side,sd*.35);cam.lookAt(look);cam.updateMatrixWorld();
    const pr=q=>v.copy(q).project(cam);let ok=true;
    for(const q of [p,head]){pr(q);if(v.z>1||v.y<bot+.03||v.y>top-.03||Math.abs(v.x)>.78)ok=false}   // room for his arms and the follow-through
    for(const q of T){pr(q);if(v.z>1||v.y>top-.04||v.y<-.35||Math.abs(v.x)>.94)ok=false}
    if(ok){const sz=(pr(head).y-pr(p).y);const sc=-sz+(fv-fov0)*.004+Math.abs(an)*.12-(o.high?hh*.012:0);if(!best||sc<best.sc)best={sc,pos:cam.position.clone(),look,fv}}}}}   // the biggest player that still fits, as straight behind him as possible
   if(best){cam.position.copy(best.pos);cam.lookAt(best.look);cam.fov=best.fv;cam.updateProjectionMatrix();S._fov=best.fv}else{cam.fov=fov0;cam.updateProjectionMatrix();S._fov=null}S._look=best?best.look:null;return best},
  confetti(p,n=120,cols=['#ff4fd8','#22d3ee','#facc15','#ffffff']){for(let i=0;i<n&&conf.length<600;i++){const m=new THREE.Mesh(cgeo,new THREE.MeshBasicMaterial({color:cols[i%cols.length],side:THREE.DoubleSide}));m.position.copy(p);scene.add(m);
   conf.push({m,v:new THREE.Vector3(rand(-3,3),rand(2,7),rand(-3,3)),r:new THREE.Vector3(rand(-9,9),rand(-9,9),rand(-9,9)),l:rand(1.6,2.6)})}},
  stop(){if(!S.alive)return;S.alive=false;if(window.__bfs3dCur===S)window.__bfs3dCur=null;ro.disconnect();removeEventListener('keydown',key);try{renderer.dispose();composer.dispose&&composer.dispose()}catch(e){}wrap.remove()},
  intro(o){return new Promise(res=>{const C=career(o.id);if(window.__bfs3dAuto){res(o.level||1);return}
   const d=document.createElement('div');d.className='a3intro';const start=clamp(C.last||1,1,5);
   d.innerHTML=`<div class="a3ibox"><small>${o.sport}</small><h3>${o.title}</h3><ul>${o.how.map(h=>`<li>${h}</li>`).join('')}</ul>
    <div class="a3lv">${LEVELS.map((n,k)=>`<button type="button" data-lv="${k+1}" class="${k+1===start?'on':''}"><b>${n}</b><span>${C.best[k+1]!=null?'Best '+C.best[k+1]:Math.round(PAY[k]*100)+'% pay'}</span></button>`).join('')}</div>
    <p class="a3goal">Every level is open. Each one is harder than the last and pays more: Rookie pays 60% of your score in points, Pro 70%, All-Star 80%, MVP 90% and Legend all of it.</p><button class="a3go" type="button">Play</button></div>`;
   ui.appendChild(d);let lv=start;
   d.querySelectorAll('[data-lv]').forEach(b=>b.onclick=e=>{e.stopPropagation();if(b.disabled)return;lv=+b.dataset.lv;d.querySelectorAll('[data-lv]').forEach(x=>x.classList.toggle('on',x===b))});
   d.querySelector('.a3go').onclick=e=>{e.stopPropagation();d.remove();ac();res(lv)}})},
  pay(lv,score){return Math.round(score*PAY[clamp(lv||5,1,5)-1])},
  record(id,lv,score){const C=career(id);C.plays++;C.last=lv;const prev=C.best[lv];if(prev==null||score>prev)C.best[lv]=score;let msg='';
   if(prev!=null&&score>prev)msg=` New best at ${LEVELS[lv-1]}.`;else if(prev==null)msg=` First ${LEVELS[lv-1]} score on the board.`;else msg=` (${LEVELS[lv-1]})`;
   if(lv<5)msg+=` ${LEVELS[lv-1]} pays ${Math.round(PAY[lv-1]*100)}%: ${S.pay(lv,score)} points.`
   try{localStorage.setItem('bfs3d_'+id,JSON.stringify(C))}catch(e){}return msg}};
 ui.querySelector('.a3snd').onclick=e=>{e.stopPropagation();MUTE=!MUTE;try{localStorage.setItem('bfs3dmute',MUTE?'1':'0')}catch(x){}e.currentTarget.textContent=MUTE?'🔇':'🔊';if(!MUTE)ac()};
 // input: everything is a press, a drag and a release, in canvas pixels with a time stamp
 let path=[];const P=e=>{const r=renderer.domElement.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top,w:r.width,h:r.height,t:S.t}};
 const cv=renderer.domElement;cv.style.touchAction='none';
 cv.addEventListener('pointerdown',e=>{ac();try{cv.setPointerCapture(e.pointerId)}catch(x){}const p=P(e);path=[p];S.onDown&&S.onDown(p)});
 cv.addEventListener('pointermove',e=>{if(!path.length)return;const p=P(e);path.push(p);if(path.length>200)path.shift();S.onMove&&S.onMove(p,path)});
 const up=e=>{if(!path.length)return;const p=P(e);path.push(p);const pp=path;path=[];S.onUp&&S.onUp(p,pp)};
 cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
 const key=e=>{if(e.code==='Space'||e.code==='Enter'){if(S.onKey){e.preventDefault();S.onKey()}}};addEventListener('keydown',key);
 // effects
 const cgeo=new THREE.PlaneGeometry(.06,.1),conf=[],ticks=[];let tsc=1,slowUntil=0,shk=0;
 // quality: 2 = full (bloom, soft shadows, sharp), 1 = no bloom pass, 0 = lower resolution and no shadows. It steps down by itself
 // when frames take too long, and the level is remembered for next time.
 let Q;try{Q=+(window.__bfs3dQ??localStorage.getItem('bfs3dq')??(low?1:2))}catch(e){Q=low?1:2}if(!(Q>=0&&Q<=2))Q=low?1:2;
 S.quality=q=>{Q=clamp(q,0,2);renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,Q===2?(low?1.5:2):Q===1?(low?1.25:1.5):.8));bloom.enabled=Q===2;
  const sh=Q>0;if(renderer.shadowMap.enabled!==sh){renderer.shadowMap.enabled=sh;scene.traverse(o=>{if(o.material)[].concat(o.material).forEach(m=>m.needsUpdate=true)})}fit();try{localStorage.setItem('bfs3dq',Q)}catch(e){}};
 S.quality(Q);if(window.__bfs3dCur&&window.__bfs3dCur!==S)window.__bfs3dCur.stop();window.__bfs3dCur=S;   // one 3D game at a time; the play page stops it through this
 let last=performance.now(),fr=0,ft=0,checks=0,frames=0;const envI=opt.envI??1;
 const loop=now=>{if(!S.alive)return;const raw=(now-last)/1000;last=now;let dt=Math.min(.05,raw);
  if(raw<.5){fr++;ft+=raw;if(fr>=45){const avg=ft/fr;fr=0;ft=0;if(avg>.024&&Q>0&&checks<4&&window.__bfs3dQ==null)S.quality(Q-1);checks++}}
  if(S.t>slowUntil)tsc=lerp(tsc,1,Math.min(1,dt*6));dt*=tsc;S.t+=dt;frames++;
  if(frames===2||frames===90)scene.traverse(o=>{if(o.material)[].concat(o.material).forEach(m=>{if('envMapIntensity' in m&&!m.userData.envSet){m.envMapIntensity=envI*(m.userData.envMul??1);m.userData.envSet=1}
   // lamps (plain bright materials) are pushed past white so they glow
   if(m.isMeshBasicMaterial&&!m.map&&!m.transparent&&!m.userData.lamp&&m.color.r+m.color.g+m.color.b>2.4){m.color.multiplyScalar(3.2);m.userData.lamp=1}})});
  ticks.forEach(p=>p.tick());
  try{S.onFrame&&S.onFrame(dt,S.t)}catch(err){console.error(err)}
  for(let i=conf.length-1;i>=0;i--){const c=conf[i];c.l-=dt;c.v.y-=6*dt;c.v.multiplyScalar(1-dt*.8);c.m.position.addScaledVector(c.v,dt);c.m.rotation.x+=c.r.x*dt;c.m.rotation.y+=c.r.y*dt;if(c.l<=0||c.m.position.y<0){scene.remove(c.m);c.m.material.dispose();conf.splice(i,1)}}
  // keep in frame: each game lists the points that must stay on screen (its players, the target); the view widens just enough
  // that they clear the score bar at the top and the tips and meters at the bottom, on a tall phone or a wide laptop alike
  let dolly0=null;
  if(S.keep){try{
   // if even the widest sensible lens can't fit them, the camera also steps back (along its own line of sight) for this frame
   if(S._dolly>0){dolly0=camera.position.clone();camera.getWorldDirection(_dv);camera.position.addScaledVector(_dv,-S._dolly);const B=S._box;if(B){camera.position.x=clamp(camera.position.x,B[0],B[1]);camera.position.z=clamp(camera.position.z,B[2],B[3])}}   // never back into the stands
   camera.updateMatrixWorld();const h=wrap.clientHeight||640,top=1-2*64/h,bot=1-2*(camera.aspect>1.1?Math.min(115,h*.17):Math.min(170,h*.24))/h;let need=0;const v=new THREE.Vector3();
   for(const q of S.keep()){if(!q)continue;v.copy(q).applyMatrix4(camera.matrixWorldInverse);if(v.z>-.2)continue;const ty=v.y/-v.z,tx=Math.abs(v.x/-v.z);
    need=Math.max(need,ty>0?ty/top:-ty/Math.max(.3,bot),tx/(.92*camera.aspect))}
   const base=Math.max(baseFov(),S._fov||0),MX=S.maxFov||Math.min(76,base+8),want=Math.min(MX,Math.max(base,2*Math.atan(need)*180/Math.PI)),mt=Math.tan(MX*Math.PI/360);
   S._dolly=clamp((S._dolly||0)+(need>mt*1.01?dt*3:need<mt*.9?-dt*1.5:0),0,6);
   if(Math.abs(want-camera.fov)>.05){camera.fov=lerp(camera.fov,want,Math.min(1,dt*(want>camera.fov?8:2.5)));camera.updateProjectionMatrix()}}catch(e){}}
  let sv=null;if(shk>.001){sv=camera.position.clone();camera.position.add(new THREE.Vector3(rand(-1,1),rand(-1,1),rand(-1,1)).multiplyScalar(shk));shk*=Math.pow(.02,dt)}
  if(Q===2)composer.render();else renderer.render(scene,camera);if(sv)camera.position.copy(sv);if(dolly0)camera.position.copy(dolly0);
  requestAnimationFrame(loop)};
 fit();requestAnimationFrame(loop);return S}

// ------------------------------------------------------------------ athletes
const _dv=new THREE.Vector3(),_tq=new THREE.Quaternion(),_up=new THREE.Vector3(0,1,0),_ik1=new THREE.Vector3(),_ik2=new THREE.Vector3();
const bones0=m=>{let h=null;m.traverse(n=>{if(!h&&n.isBone&&/Hips$/.test(n.name))h=n});const v=new THREE.Vector3();if(h)h.getWorldPosition(v);return v};
const HEMS=[[0,0],[.018,0],[-.018,0],[0,.018],[0,-.018],[.01,.01],[-.01,-.01],[.01,-.01],[-.01,.01]];   // paint samples around each point (metres)
// each sport's body type (research/body_build2.py): football, basketball, soccer, hockey, baseball, and a base athletic build
const GLB={};const loadGLB=(b='base')=>GLB[b]||(GLB[b]=new GLTFLoader().loadAsync(new URL(`../assets3d/athlete_${b}.glb`,import.meta.url).href).catch(()=>b==='base'?Promise.reject(new Error('no athlete model')):loadGLB('base')));
export const BUILD={football:'football',basketball:'basketball',soccer:'soccer',keeper:'soccer',hockey:'hockey',goalie:'hockey',baseball:'baseball'};
// which bone each bone points at (a segment's direction runs from the bone to this child)
const CHILD={Hips:'Spine',Spine:'Spine1',Spine1:'Spine2',Spine2:'Neck',Neck:'Head',Head:'HeadTop_End',
 LeftShoulder:'LeftArm',LeftArm:'LeftForeArm',LeftForeArm:'LeftHand',LeftHand:'LeftHandMiddle1',RightShoulder:'RightArm',RightArm:'RightForeArm',RightForeArm:'RightHand',RightHand:'RightHandMiddle1',
 LeftUpLeg:'LeftLeg',LeftLeg:'LeftFoot',LeftFoot:'LeftToeBase',RightUpLeg:'RightLeg',RightLeg:'RightFoot',RightFoot:'RightToeBase'};
const CHAIN=['Spine','Spine1','Spine2','Neck','Head','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'];
const _a=new THREE.Vector3(),_b=new THREE.Vector3(),_q=new THREE.Quaternion(),_q2=new THREE.Quaternion(),_pq=new THREE.Quaternion(),_id=new THREE.Quaternion(),_ow=new THREE.Quaternion();
function aimBones(ath){const C=ath.cur;let any=false;for(const n in C)if(C[n].w>.002){any=true;break}if(!any)return;ath.obj.updateMatrixWorld(true);ath.obj.getWorldQuaternion(_ow);
 for(const n of CHAIN){const e=C[n];if(!e||e.w<=.002)continue;const b=ath.bones[n],c=ath.bones[CHILD[n]];if(!b||!c)continue;
  b.getWorldPosition(_a);c.getWorldPosition(_b);const cur=_b.sub(_a).normalize();const want=_a.copy(e.d).applyQuaternion(_ow);
  _q.setFromUnitVectors(cur,want);_q2.copy(_id).slerp(_q,clamp(e.w,0,1));
  b.getWorldQuaternion(_pq);_pq.premultiply(_q2);b.parent.getWorldQuaternion(_q);b.quaternion.copy(_q.invert().multiply(_pq));b.updateMatrixWorld(true)}}
export async function athlete(kit={}){
 const g=await loadGLB(kit.build);const model=SkeletonUtils.clone(g.scene);const obj=new THREE.Group();obj.add(model);
 model.traverse(n=>{if(!n.isMesh)return;n.castShadow=true;n.receiveShadow=true;n.frustumCulled=false;const isJ=/joint/i.test(n.name)||/joint/i.test(n.material&&n.material.name||'');
  if(kit.paint){// the uniform is painted onto the body itself, by which bone each part of the skin follows, so it moves and folds with him
   n.geometry=n.geometry.clone();const si=n.geometry.attributes.skinIndex,sw=n.geometry.attributes.skinWeight,sk=n.skeleton,col=new Float32Array(si.count*3),cc=new THREE.Color();
   model.updateMatrixWorld(true);const hipY=bones0(model).y,pos=n.geometry.attributes.position,wv=new THREE.Vector3();
   for(let i=0;i<si.count;i++){let best=0,bw=-1;for(let k=0;k<4;k++){const w=sw.getComponent(i,k);if(w>bw){bw=w;best=si.getComponent(i,k)}}
    wv.fromBufferAttribute(pos,i);   // the body's own (bind-pose, metres) position, the same frame as the bones' rest positions
    const bn=sk.bones[best].name.replace(/^mixamorig:?/,''),ax=Math.abs(wv.x);let r=0,gg=0,bb=0;
    for(const[dy,dx]of HEMS){cc.set(kit.paint(bn,isJ,wv.y-hipY+dy,Math.max(0,ax+dx),wv.y+dy));r+=cc.r;gg+=cc.g;bb+=cc.b}
    col[i*3]=r/HEMS.length;col[i*3+1]=gg/HEMS.length;col[i*3+2]=bb/HEMS.length}
   n.geometry.setAttribute('color',new THREE.BufferAttribute(col,3));
   n.material=new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.74,metalness:0,sheen:.14,sheenRoughness:.75,sheenColor:new THREE.Color('#ffffff'),specularIntensity:.55})}
  else if(kit.skin){const col=new THREE.Color(kit.skin);if(isJ)col.multiplyScalar(.9);n.material=new THREE.MeshPhysicalMaterial({color:col,roughness:.6,sheen:.55,sheenRoughness:.55,sheenColor:new THREE.Color('#ffc2a8'),clearcoat:.06})}
  else n.material=new THREE.MeshPhysicalMaterial({color:new THREE.Color(isJ?(kit.joints||'#1f2937'):(kit.body||'#1d4ed8')),roughness:isJ?.45:.32,metalness:isJ?.35:.05,clearcoat:isJ?.2:.6,clearcoatRoughness:.25})});
 const bones={};model.traverse(n=>{if(n.isBone)bones[n.name.replace(/^mixamorig:?/,'')]=n});
 const mixer=new THREE.AnimationMixer(model);const acts={};for(const c of g.animations)acts[c.name]=mixer.clipAction(c);let cur=null;
 const ath={obj,model,bones,mixer,pose:{},cur:{},w:0,tw:0,drop:0,tdrop:0,gear:[],head:!!kit.head,
  play(name,fade=.2){const a=acts[name];if(!a||cur===a)return;a.reset().setEffectiveWeight(1).fadeIn(fade).play();if(cur)cur.fadeOut(fade);cur=a},
  stopAnim(){if(cur){cur.fadeOut(.15);cur=null}},
  update(dt){mixer.update(dt);
   // poses blend in and out smoothly (about a tenth of a second), so every move reads as motion, not a snap
   const k=1-Math.exp(-dt*(ath.rate||16));ath.drop+=(ath.tdrop-ath.drop)*k;model.position.y=-ath.drop;
   ath.twH=(ath.twH||0)+(((ath.pose.twH||0)*ath.tw)-(ath.twH||0))*k;ath.twC=(ath.twC||0)+(((ath.pose.twC||0)*ath.tw)-(ath.twC||0))*k;
   for(const n of CHAIN){const t=ath.pose[n],c=ath.cur[n];if(!t&&!c)continue;
    if(!c){ath.cur[n]={d:new THREE.Vector3(...t).normalize(),w:0};continue}
    if(t){c.d.lerp(_a.set(t[0],t[1],t[2]).normalize(),k).normalize();c.w+=(ath.tw-c.w)*k}else{c.w+=(0-c.w)*k;if(c.w<.002)delete ath.cur[n]}}
   // the built head replaces the mannequin's (its own head is shrunk away), on a shorter, slimmer neck
   if(ath.head){bones.Neck.scale.set(.8,.62,.8);bones.Head.scale.setScalar(.001);
    // an athlete's build: slimmer hips, fuller shoulders and arms (each bone's own scale, undone on its children so nothing stretches)
    // (the body's athletic proportions are built into the model itself: assets3d/athlete_*.glb)
    }
   // the twist goes on before the limbs are aimed, so the legs and arms still point where the pose says (feet stay planted)
   // the twist is applied to the bone's own (animated or resting) turn each frame, never on top of last frame's twist: when no
   // animation clip rewrites the bone, its turn from last frame is put back first, so a kick can't wind him round in circles
   for(const[bn,tw]of[['Hips',ath.twH||0],['Spine1',ath.twC||0]]){const b=bones[bn];if(!b)continue;const T=ath._tw||(ath._tw={});const r=T[bn];
    if(r&&b.quaternion.equals(r.out))b.quaternion.copy(r.base);
    if(Math.abs(tw)<=.002){T[bn]=null;continue}
    const base=b.quaternion.clone();_tq.setFromAxisAngle(_up,tw);b.quaternion.premultiply(_tq);T[bn]={base,out:b.quaternion.clone()}}
   // hands placed by two-bone IK: a pose can say where each hand goes (hR, hL, in his own frame, metres from his feet) and
   // which way the elbow points (eR, eL); the arms are worked out from that every frame, so two hands can hold one bat
   for(const sd of ['R','L']){const T=ath.pose['h'+sd];const key='_h'+sd;
    if(!T){ath[key]=null;continue}const want=_a.set(...T);if(!ath[key])ath[key]=want.clone();else ath[key].lerp(want,k);
    const side=sd==='R'?'Right':'Left',A=bones[side+'Arm'],F=bones[side+'ForeArm'],H=bones[side+'Hand'];if(!A||!F||!H)continue;
    if(!ath._len)ath._len={};if(!ath._len[sd]){A.getWorldPosition(_b);F.getWorldPosition(_ik1);const a=_b.distanceTo(_ik1);H.getWorldPosition(_ik2);ath._len[sd]=[a,_ik1.distanceTo(_ik2)]}
    const [la,lb]=ath._len[sd];obj.updateMatrixWorld(true);A.getWorldPosition(_b);const Sw=_b.clone(),Tw=obj.localToWorld(ath[key].clone());
    const u=Tw.clone().sub(Sw);const d=clamp(u.length(),Math.abs(la-lb)+.01,la+lb-.002);u.normalize();
    obj.getWorldQuaternion(_ow);const pole=new THREE.Vector3(...(ath.pose['e'+sd]||[sd==='R'?-.3:.3,-1,-.1])).applyQuaternion(_ow);
    pole.sub(u.clone().multiplyScalar(pole.dot(u))).normalize();
    const ca=(la*la+d*d-lb*lb)/(2*la*d),sa=Math.sqrt(Math.max(0,1-ca*ca));const E=Sw.clone().addScaledVector(u,la*ca).addScaledVector(pole,la*sa);
    obj.getWorldQuaternion(_ow);const inv=_ow.clone().invert();const ua=E.clone().sub(Sw).normalize().applyQuaternion(inv),uf=Tw.clone().sub(E).normalize().applyQuaternion(inv);
    ath.pose[side+'Arm']=[ua.x,ua.y,ua.z];ath.pose[side+'ForeArm']=[uf.x,uf.y,uf.z]}
   // a held bat (or stick) can follow the pose's own direction for it, blended like everything else
   if(ath.pose.bat){const w=_a.set(...ath.pose.bat).normalize();if(!ath.batDir)ath.batDir=w.clone();else ath.batDir.lerp(w,k).normalize()}
   aimBones(ath);if(ath.gear.length)syncGear(ath)}};
 if(kit.gear)kit.gear.forEach(x=>wear(ath,x));return ath}

// poses: where each body segment points, in the athlete's own frame (x = his left, y = up, z = the way he faces). drop lowers the
// whole body (for kneeling and crouching), in metres.
export const POSES={
 shootDip:{Spine:[0,1,.18],hR:[-.06,1.0,.3],hL:[.14,1.02,.28],eR:[-.3,-1,0],eL:[.4,-1,0],RightUpLeg:[-.08,-1,.42],RightLeg:[0,-1,-.38],LeftUpLeg:[.08,-1,.42],LeftLeg:[0,-1,-.38],drop:.16},
 shootSet:{Spine:[0,1,.05],hR:[-.08,1.72,.3],hL:[.13,1.69,.24],eR:[-.1,-.45,1],eL:[.9,-.3,.2],RightHand:[0,.45,.9],RightUpLeg:[-.05,-1,.25],RightLeg:[0,-1,-.2],LeftUpLeg:[.05,-1,.25],LeftLeg:[0,-1,-.2],drop:.05},
 shootRelease:{Spine:[0,1,-.02],hR:[-.06,2.02,.52],hL:[.17,1.8,.24],eR:[-.05,-.2,1],eL:[.9,-.2,.2],RightHand:[0,-.55,.85],RightUpLeg:[-.05,-1,.02],RightLeg:[0,-1,0],LeftUpLeg:[.05,-1,.02],LeftLeg:[0,-1,0],drop:-.04},
 // a right-footed kick, from slow-motion video of penalties and place kicks: the plant (left foot beside the ball, kicking knee
 // cocked with the heel up behind him, left arm out wide for balance, a slight lean back), the strike (thigh driving through,
 // the shin snapping straight down at the ball) and the follow-through (the leg swings on up to about hip height, body leaning
 // back, arms out). Each one blends into the next, so the kick reads as one motion.
 kickBack:{twH:-.28,twC:-.12,Spine:[.08,1,-.06],RightUpLeg:[-.06,-.82,-.55],RightLeg:[0,.3,-.95],LeftUpLeg:[.1,-1,.14],LeftLeg:[.02,-1,-.06],LeftArm:[1,.12,.28],LeftForeArm:[.8,.25,.5],RightArm:[-.55,-.7,-.35],RightForeArm:[-.3,-.6,.45],drop:.07},
 kickStrike:{twH:.05,twC:0,Spine:[.06,1,-.12],RightUpLeg:[-.05,-.82,.55],RightLeg:[0,-.96,.28],LeftUpLeg:[.1,-1,-.04],LeftLeg:[.02,-1,-.1],LeftArm:[1,.08,.05],LeftForeArm:[.85,.3,.4],RightArm:[-.7,-.5,.35],RightForeArm:[-.4,-.4,.8],drop:.06},
 kickThrough:{twH:.3,twC:.16,Spine:[.05,1,-.24],RightUpLeg:[-.06,-.38,.92],RightLeg:[0,-.15,1],LeftUpLeg:[.1,-1,-.12],LeftLeg:[0,-1,-.12],LeftArm:[.92,.25,-.25],LeftForeArm:[.7,.3,-.3],RightArm:[-.6,-.25,.75],RightForeArm:[-.3,-.1,.95],drop:.04},
 keeperReady:{Spine:[0,1,.35],RightArm:[-.7,-.4,.6],RightForeArm:[-.2,.2,1],LeftArm:[.7,-.4,.6],LeftForeArm:[.2,.2,1],RightUpLeg:[-.3,-1,.6],RightLeg:[0,-1,-.4],LeftUpLeg:[.3,-1,.6],LeftLeg:[0,-1,-.4],drop:.12},
 dive:{RightArm:[-.3,1,.2],RightForeArm:[-.2,1,.1],LeftArm:[.3,1,.2],LeftForeArm:[.2,1,.1],RightUpLeg:[-.1,-1,0],RightLeg:[0,-1,0],LeftUpLeg:[.1,-1,0],LeftLeg:[0,-1,0]},
 celebrate:{RightArm:[-.5,.85,0],RightForeArm:[-.4,.9,0],LeftArm:[.5,.85,0],LeftForeArm:[.4,.9,0]},
 kneel:{Spine:[0,1,.25],RightUpLeg:[-.12,0,1],RightLeg:[0,-1,0],LeftUpLeg:[.12,-.9,-.1],LeftLeg:[0,-.1,-1],RightArm:[-.3,-.6,.7],RightForeArm:[.2,-.5,.8],LeftArm:[.3,-.6,.7],LeftForeArm:[-.2,-.5,.8],drop:.46},
 batStance:{Spine:[-.06,1,.2],hR:[-.1,1.5,.2],hL:[-.06,1.43,.21],eR:[-.5,-1,-.2],eL:[.2,-1,.1],bat:[-.42,.88,-.2],RightUpLeg:[-.36,-1,.06],RightLeg:[-.05,-1,-.22],LeftUpLeg:[.36,-1,.06],LeftLeg:[.05,-1,-.22],twC:-.15,drop:.1},
 batLoad:{Spine:[-.16,1,.18],hR:[-.2,1.52,.13],hL:[-.16,1.45,.15],eR:[-.6,-1,-.2],eL:[.1,-1,.1],bat:[-.55,.8,-.25],RightUpLeg:[-.3,-1,.06],RightLeg:[-.08,-1,-.25],LeftUpLeg:[.55,-.9,.04],LeftLeg:[.08,-1,-.12],twH:-.15,twC:-.4,drop:.12},
 batLaunch:{Spine:[0,1,.24],hR:[-.04,1.27,.3],hL:[0,1.2,.32],eR:[-.3,-1,-.3],eL:[.3,-1,.2],bat:[-.62,.45,-.62],RightUpLeg:[-.32,-1,.12],RightLeg:[.12,-1,.05],LeftUpLeg:[.5,-1,.05],LeftLeg:[0,-1,.02],twH:.6,twC:.15,drop:.11},
 batSwing:{Spine:[.12,1,.2],hR:[.1,1.02,.44],hL:[.16,.98,.42],eR:[-.2,-1,-.3],eL:[.5,-1,0],bat:[.12,-.08,1],RightUpLeg:[-.22,-1,.2],RightLeg:[.3,-1,.15],LeftUpLeg:[.48,-1,.02],LeftLeg:[0,-1,0],twH:1.1,twC:.65,drop:.09},
 batFollow:{Spine:[.2,1,.04],hR:[.26,1.48,-.02],hL:[.3,1.44,0],eR:[.3,-.6,.8],eL:[.8,-.4,-.2],bat:[-.35,.35,-.87],RightUpLeg:[-.12,-1,.28],RightLeg:[.45,-.9,.2],LeftUpLeg:[.45,-1,0],LeftLeg:[0,-1,.02],twH:1.4,twC:1.05,drop:.06},
 pitchSet:{RightArm:[-.3,-.7,.4],RightForeArm:[.6,.6,.5],LeftArm:[.3,-.7,.4],LeftForeArm:[-.6,.6,.5]},
 pitchCock:{Spine:[0,1,-.1],RightArm:[-1,.2,-.3],RightForeArm:[-.2,1,-.3],LeftArm:[.6,.1,.8],LeftForeArm:[0,.3,1],LeftUpLeg:[.2,-.2,.95],LeftLeg:[0,-1,.2]},
 pitchThrow:{Spine:[0,1,.6],RightArm:[-.2,.3,1],RightForeArm:[.2,-.4,.9],LeftArm:[.8,-.6,-.2],LeftForeArm:[.3,-.8,0],LeftUpLeg:[.15,-.8,.6],LeftLeg:[0,-1,-.1],RightUpLeg:[-.15,-.7,-.7],RightLeg:[0,-.4,-.9]},
 butterfly:{Spine:[0,1,.2],RightUpLeg:[-.25,-.6,.75],RightLeg:[-.9,-.35,-.25],LeftUpLeg:[.25,-.6,.75],LeftLeg:[.9,-.35,-.25],RightArm:[-.7,-.3,.6],RightForeArm:[-.2,.1,1],LeftArm:[.8,-.1,.6],LeftForeArm:[.3,.3,.9],drop:.42},
 stickReady:{Spine:[0,1,.75],RightArm:[-.3,-.7,.6],RightForeArm:[.2,-.6,.8],LeftArm:[.4,-.4,.8],LeftForeArm:[-.4,-.4,.8],RightUpLeg:[-.2,-1,.7],RightLeg:[0,-1,-.45],LeftUpLeg:[.2,-1,.7],LeftLeg:[0,-1,-.45],drop:.14},
 stickShoot:{Spine:[.2,1,.5],RightArm:[.1,-.5,.85],RightForeArm:[.4,-.3,.85],LeftArm:[.6,0,.8],LeftForeArm:[.5,.3,.8],RightUpLeg:[-.2,-1,.5],RightLeg:[0,-1,-.3],LeftUpLeg:[.2,-1,.6],LeftLeg:[0,-1,-.35],drop:.1}};
export function setPose(ath,p,w=1,snap=false){const P=typeof p==='string'?POSES[p]:p;ath.pose=P?{...P}:{};/* a copy: IK writes into it */ath.tw=P&&Object.keys(P).length?clamp(w,0,1):0;ath.w=ath.tw;ath.tdrop=(P&&P.drop||0)*clamp(w,0,1);
 if(snap){ath.drop=ath.tdrop;for(const n of CHAIN){const t=ath.pose[n];if(t)ath.cur[n]={d:new THREE.Vector3(...t).normalize(),w:ath.tw};else delete ath.cur[n]}}}

// ------------------------------------------------------------------ gear: uniforms with numbers, helmets, faces, worn on the skeleton
// Each piece rides a bone: every frame it takes the bone's world position and turn (not its scale) plus its own offset.
const _gm=new THREE.Matrix4(),_gp=new THREE.Vector3(),_gq=new THREE.Quaternion(),_gs=new THREE.Vector3(),_go=new THREE.Matrix4(),_one=new THREE.Vector3(1,1,1);
function syncGear(ath){ath.obj.updateMatrixWorld(true);_go.copy(ath.obj.matrixWorld).invert();
 for(const g of ath.gear){const b=ath.bones[g.bone];if(!b)continue;b.matrixWorld.decompose(_gp,_gq,_gs);_gm.compose(_gp,_gq,_one).multiply(g.off);g.mesh.matrix.copy(_go).multiply(_gm)}}
export function wear(ath,{bone,mesh,pos=[0,0,0],rot=[0,0,0]}){mesh.matrixAutoUpdate=false;mesh.traverse(n=>{if(n.isMesh){n.castShadow=true;n.frustumCulled=false}if(n!==mesh)n.matrixAutoUpdate=true});
 const off=new THREE.Matrix4().compose(new THREE.Vector3(...pos),new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),_one);ath.obj.add(mesh);ath.gear.push({bone,mesh,off});return mesh}
const fab=(color,o={})=>new THREE.MeshPhysicalMaterial({color,roughness:o.r??.8,metalness:0,sheen:o.sheen??.3,sheenColor:new THREE.Color(color).multiplyScalar(1.3),sheenRoughness:.5,side:o.side??THREE.FrontSide,transparent:!!o.tr,depthWrite:!o.tr});
function numTex(num,col,trim,name,small){return canvasTex(256,256,(c,w,h)=>{c.clearRect(0,0,w,h);c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
 if(name&&!small){c.font='800 34px "Barlow Condensed",Impact,sans-serif';c.lineWidth=5;c.strokeStyle=trim;c.fillStyle='#ffffff';c.strokeText(name,w/2,32);c.fillText(name,w/2,32)}
 c.font=`900 ${small?150:170}px "Barlow Condensed",Impact,sans-serif`;c.lineWidth=12;c.strokeStyle=trim;c.fillStyle='#ffffff';c.strokeText(num,w/2,small?128:150);c.fillText(num,w/2,small?128:150)})}
// a number (and name) printed on the shirt: a curved decal that rides the upper back or chest
function decal(num,col,trim,name,front,r=.15){const g=new THREE.CylinderGeometry(r,r,front?.14:.24,20,1,true,front?-.45:Math.PI-.62,front?.9:1.24);
 const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({map:numTex(num,col,trim,name,front),transparent:true,alphaTest:.25,roughness:.7,side:THREE.DoubleSide}));return m}
// a uniform for each sport: which colour goes on each part of the body, and the gear worn on top (helmets, pads, gloves, numbers)
export function kit(sport,col,trim,num='',name='',skin='#c68642'){const G=[];const add=(bone,mesh,pos,rot)=>G.push({bone,mesh,pos,rot});
 const SH='#111827',WH='#f1f5f9';
 // the colour of each body part, by the bone it follows
 const P={jersey:/^(Spine|Spine1|Spine2|LeftShoulder|RightShoulder)$/,upperArm:/^(Left|Right)Arm$/,foreArm:/^(Left|Right)ForeArm$/,hand:/Hand/,hips:/^Hips$/,thigh:/UpLeg$/,shin:/^(Left|Right)Leg$/,foot:/(Foot|ToeBase)/};
 const pal={basketball:{upperArm:skin,foreArm:skin,hips:col,thigh:col,shin:skin,foot:'#f8fafc'},soccer:{upperArm:col,foreArm:skin,hips:WH,thigh:WH,shin:col,foot:SH},
  keeper:{upperArm:col,foreArm:col,hand:WH,hips:SH,thigh:SH,shin:col,foot:SH},football:{upperArm:col,foreArm:skin,hips:'#e5e7eb',thigh:'#e5e7eb',shin:col,foot:SH},
  baseball:{upperArm:col,foreArm:skin,hips:WH,thigh:WH,shin:col,foot:SH},hockey:{upperArm:col,foreArm:col,hand:SH,hips:SH,thigh:col,shin:col,foot:SH},
  goalie:{upperArm:col,foreArm:col,hand:WH,hips:col,thigh:WH,shin:WH,foot:SH}}[sport]||{};
 // where each piece of the uniform ends, so the hems are clean lines: sleeve (how far out the arm, in the T-pose), shorts or pants
 // and socks (height relative to the hips; the knee is about -.5, the ankle about -.95)
 const CUT={basketball:{sl:.17,sh:-.46,so:-.84,soC:'#f8fafc'},soccer:{sl:.33,sh:-.28,so:-.5},keeper:{sl:.69,sh:-.28,so:-.5},football:{sl:.31,sh:-.56,so:-.6},
  baseball:{sl:.31,sh:-.6,so:-.62},hockey:{sl:.69,sh:-.36,so:-.4},goalie:{sl:.69,sh:-.36,so:-.4}}[sport]||{sl:.3,sh:-.3,so:-.6};
 const paint=(b,isJ,y=0,ax=0,ya=1)=>{
  if(/Hand/.test(b))return pal.hand||skin;
  if(/(Foot|ToeBase|Toe_End)/.test(b)||ya<.1)return pal.foot||SH;
  if(/^Neck|Head/.test(b))return skin;
  if(/(Shoulder|Arm)$/.test(b))return ax<CUT.sl?col:(ax<CUT.sl+.02&&CUT.sl>.2?(trim||col):(CUT.sl>.6?col:skin));        // a trim band at the sleeve's end
  if(/^(Hips|Spine|Spine1|Spine2)$/.test(b))return y>.05?col:(pal.hips||col);                                             // the shirt comes down to the waist
  if(/(UpLeg|Leg)$/.test(b)){if(y>CUT.sh)return pal.thigh||pal.hips||col;if(y>CUT.so)return CUT.sh>-.4&&pal.shin&&pal.shin!==skin&&CUT.so>-.45?pal.shin:skin;return CUT.soC||pal.shin||col}
  return skin};
  const paintJ=(...a)=>paint(...a);
 const shell=(c2,r=.135)=>new THREE.Mesh(new THREE.SphereGeometry(r,32,20,0,Math.PI*2,0,Math.PI*.58),new THREE.MeshPhysicalMaterial({color:c2,roughness:.22,clearcoat:1,clearcoatRoughness:.08,metalness:.1}));
 if(num!==''){add('Spine2',decal(num,col,trim,name,false,.155),[0,.02,-.005]);if(sport!=='goalie')add('Spine2',decal(num,col,trim,'',true,.15),[0,-.01,.01])}
 if(sport==='football'){const h=shell(col,.118);h.scale.set(1.02,1.1,1.14);const mask=new THREE.Group();const mm=new THREE.MeshStandardMaterial({color:'#9ca3af',metalness:.85,roughness:.25});
   for(let k=0;k<3;k++){const bar=new THREE.Mesh(new THREE.TorusGeometry(.135,.008,8,24,Math.PI*.8),mm);bar.rotation.set(Math.PI/2,0,Math.PI*1.1);bar.position.y=-.035-k*.038;mask.add(bar)}
   const vb=new THREE.Mesh(new THREE.BoxGeometry(.008,.11,.008),mm);vb.position.set(0,-.07,.135);mask.add(vb);
   const st=new THREE.Mesh(new THREE.BoxGeometry(.03,.006,.24),new THREE.MeshStandardMaterial({color:trim}));st.position.y=.116;h.add(st,mask);add('Head',h,[0,.085,.03]);
   const pads=new THREE.Mesh(new THREE.SphereGeometry(.2,28,12,0,Math.PI*2,0,Math.PI*.4),fab(col,{r:.7}));pads.scale.set(1.1,.55,.8);add('Spine2',pads,[0,.07,0])}
 else if(sport==='hockey'){const h=shell(col,.14);const vis=new THREE.Mesh(new THREE.SphereGeometry(.142,24,8,-Math.PI*.35,Math.PI*.7,Math.PI*.45,Math.PI*.17),new THREE.MeshPhysicalMaterial({color:'#e0f2fe',transparent:true,opacity:.3,roughness:.05,side:THREE.DoubleSide}));h.add(vis);add('Head',h,[0,.085,.015]);
   for(const s of ['Left','Right']){const bl=new THREE.Mesh(new THREE.BoxGeometry(.01,.045,.28),new THREE.MeshStandardMaterial({color:'#e5e7eb',metalness:.9,roughness:.2}));add(s+'Foot',bl,[0,-.1,.05])}}
 else if(sport==='goalie'){const m=shell('#f8fafc',.15);const cage=new THREE.Mesh(new THREE.SphereGeometry(.152,14,8,-Math.PI*.4,Math.PI*.8,Math.PI*.38,Math.PI*.36),new THREE.MeshStandardMaterial({color:'#111827',wireframe:true}));m.add(cage);add('Head',m,[0,.08,.015]);
   const padM=new THREE.MeshPhysicalMaterial({color:'#f8fafc',roughness:.5,clearcoat:.4}),trimM=new THREE.MeshStandardMaterial({color:col,roughness:.6});
   for(const s of ['Left','Right']){const sh=new THREE.Mesh(new THREE.BoxGeometry(.2,.52,.16),padM);const st=new THREE.Mesh(new THREE.BoxGeometry(.205,.06,.165),trimM);st.position.y=.1;sh.add(st);add(s+'Leg',sh,[0,-.22,.05]);
    add(s+'UpLeg',new THREE.Mesh(new THREE.BoxGeometry(.2,.3,.16),padM),[0,-.22,.06])}
   add('LeftHand',new THREE.Mesh(new THREE.CylinderGeometry(.14,.12,.07,20),padM),[.08,0,0],[0,0,Math.PI/2]);add('RightHand',new THREE.Mesh(new THREE.BoxGeometry(.05,.3,.2),trimM),[.06,0,0]);
   const chest=new THREE.Mesh(new THREE.SphereGeometry(.22,24,12),fab(col,{r:.7}));chest.scale.set(1.15,.9,.75);add('Spine2',chest,[0,-.02,.01])}
 else if(sport==='baseball'){const h=shell(col,.118);const brim=new THREE.Mesh(new THREE.CylinderGeometry(.1,.1,.01,24,1,false,-Math.PI/2,Math.PI),new THREE.MeshStandardMaterial({color:col,roughness:.4}));brim.position.set(0,.012,.075);brim.scale.set(1,1,.9);h.add(brim);add('Head',h,[0,.13,.02])}
 else if(sport==='basketball'){const hb=new THREE.Mesh(new THREE.TorusGeometry(.083,.012,8,32),fab(trim));hb.rotation.x=Math.PI/2;add('Head',hb,[0,.13,.02])}
 return {paint:paintJ,gear:G,hat:/football|hockey|goalie/.test(sport)}}
// a head, built here: a sculpted skull and jaw, cheekbones, brow, eye sockets with eyes and lids, nose, lips, ears and hair
const HAIR=['#16110d','#2b1d14','#3b2416','#1c1917','#4a3426','#0f0d0b'];
function headGeo(){const g=new THREE.SphereGeometry(1,72,54),p=g.attributes.position,v=new THREE.Vector3();
 const bump=(x,y,z,cx,cy,cz,r)=>{const d=Math.hypot(x-cx,y-cy,z-cz);return d<r?Math.pow(1-d/r,2):0};
 for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);let x=v.x*.077,y=v.y*.104,z=v.z*.093;
  if(y<-.005){const t=Math.min(1,(-y-.005)/.095);x*=1-.32*t*t;z*=z>0?1-.1*t:1-.42*t;y-=.006*t}            // the jaw narrows and the back of the neck tucks in
  if(z<0&&y>-.02)z*=1.05;                                                                             // a fuller back of the head
  if(z>0&&Math.abs(y)<.06)z*=.97;                                                                     // a flatter face
  for(const sx of [-1,1]){z-=.009*bump(x,y,z,sx*.033,.02,.085,.03);z+=.006*bump(x,y,z,sx*.052,-.008,.07,.03);x+=sx*.003*bump(x,y,z,sx*.06,-.01,.05,.035)}   // eye sockets, cheekbones
  z+=.004*bump(x,y,z,0,.04,.086,.05);                                                                 // brow ridge
  z+=.005*bump(x,y,z,0,-.085,.06,.03);y-=.004*bump(x,y,z,0,-.09,.05,.03);                             // chin
  p.setXYZ(i,x,y,z)}
 g.computeVertexNormals();return g}
let HG=null;
export function face(skin){const G=[],sk=new THREE.Color(skin),add=(mesh,pos,rot)=>G.push({bone:'Head',mesh,pos,rot});
 const skinM=new THREE.MeshPhysicalMaterial({color:sk,roughness:.58,sheen:.35,sheenRoughness:.6,sheenColor:new THREE.Color('#ffb59c'),specularIntensity:.5});
 const head=new THREE.Group();head.add(new THREE.Mesh(HG||(HG=headGeo()),skinM));
 const lipM=new THREE.MeshPhysicalMaterial({color:sk.clone().lerp(new THREE.Color('#7a3a33'),.3),roughness:.45,clearcoat:.15});
 const white=new THREE.MeshPhysicalMaterial({color:'#d9d2c8',roughness:.25,clearcoat:.6});const hsl={};sk.getHSL(hsl);
 const irisC=hsl.l<.45?['#2a1a10','#20140c','#3b2414'][Math.floor(Math.random()*3)]:['#3b2414','#20140c','#4b5b3b','#3d5f80','#5a3a1e'][Math.floor(Math.random()*5)];
 for(const sx of [-1,1]){const e=new THREE.Group();const ball=new THREE.Mesh(new THREE.SphereGeometry(.0118,16,12),white);e.add(ball);
  const ir=new THREE.Mesh(new THREE.CircleGeometry(.0062,20),new THREE.MeshStandardMaterial({color:irisC,roughness:.3}));ir.position.z=.0117;e.add(ir);
  const pu=new THREE.Mesh(new THREE.CircleGeometry(.0026,16),new THREE.MeshBasicMaterial({color:'#050505'}));pu.position.z=.0119;e.add(pu);e.position.set(sx*.032,.02,.076);e.scale.setScalar(.9);head.add(e);
  const lid=new THREE.Mesh(new THREE.SphereGeometry(.0128,16,8,0,Math.PI*2,0,Math.PI*.42),skinM);lid.position.copy(e.position);lid.rotation.x=-.25;head.add(lid);
  const brow=new THREE.Mesh(new THREE.CapsuleGeometry(.0028,.022,4,8),new THREE.MeshStandardMaterial({color:'#17110c',roughness:.9}));brow.rotation.z=Math.PI/2+sx*.12;brow.position.set(sx*.034,.036,.088);head.add(brow);
  const ear=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),skinM);ear.scale.set(.008,.026,.017);ear.position.set(sx*.077,.005,-.004);ear.rotation.y=sx*.35;head.add(ear)}
 const nose=new THREE.Mesh(new THREE.CapsuleGeometry(.0095,.03,6,12),skinM);nose.position.set(0,.0,.094);nose.rotation.x=-.42;head.add(nose);
 for(const sx of [-1,1]){const w=new THREE.Mesh(new THREE.SphereGeometry(.0085,12,8),skinM);w.position.set(sx*.0105,-.012,.091);head.add(w)}
 const lipG=new THREE.SphereGeometry(1,20,12),up=new THREE.Mesh(lipG,lipM);up.scale.set(.021,.0042,.008);up.position.set(0,-.0335,.085);head.add(up);   // lips: soft ellipsoids, not tubes
 const lo=new THREE.Mesh(lipG,lipM);lo.scale.set(.019,.0052,.0085);lo.position.set(0,-.0405,.0835);head.add(lo);
 const ml=new THREE.Mesh(new THREE.BoxGeometry(.036,.0012,.002),new THREE.MeshStandardMaterial({color:sk.clone().multiplyScalar(.35),roughness:.8}));ml.position.set(0,-.037,.0905);head.add(ml);
 head.scale.setScalar(1.14);add(head,[0,.075,.03]);return G}
function hair(c2){const style=Math.floor(Math.random()*3);const tex=canvasTex(256,128,(c,w,h)=>{c.fillStyle=c2;c.fillRect(0,0,w,h);for(let i=0;i<2500;i++){c.strokeStyle=`rgba(${Math.random()<.5?'0,0,0':'255,255,255'},${Math.random()*.12})`;c.beginPath();const x=Math.random()*w,y=Math.random()*h;c.moveTo(x,y);c.lineTo(x+rand(-3,3),y+rand(3,9));c.stroke()}});
 const g=new THREE.SphereGeometry(1,48,24,0,Math.PI*2,0,Math.PI*(style===2?.58:.52));const p=g.attributes.position,v=new THREE.Vector3();
 for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const n=style===2?1+.06*Math.sin(v.x*40)*Math.sin(v.y*40)*Math.sin(v.z*40):1;p.setXYZ(i,v.x*.081*n,v.y*.11*n,v.z*.097*n)}g.computeVertexNormals();
 const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({map:tex,roughness:.95,color:'#ffffff'}));m.rotation.x=.38;m.scale.setScalar(1.14);return m}
export const SKIN=['#8d5524','#c68642','#e0ac69','#5c3a1e','#f1c27d','#a0673f'];
// a player in uniform: a skin tone, a built head and face, hair (under a cap or helmet it stays hidden), the sport's uniform and gear
export function player(sport,col,trim,num,name='',build){const sk=SKIN[Math.floor(Math.random()*SKIN.length)];const K=kit(sport,col,trim,String(num),name,sk);
 const G=[...face(sk),...K.gear];if(!K.hat)G.push({bone:'Head',mesh:hair(HAIR[Math.floor(Math.random()*HAIR.length)]),pos:[0,.09,.02]});
 return athlete({paint:K.paint,head:true,gear:G,build:build||BUILD[sport]||'base'})}

// ------------------------------------------------------------------ the crowd: low-poly fans, instanced (one draw call for all of them)
export function crowd(scene,rows,o={}){const pal=o.pal||['#1d4ed8','#f8fafc','#dc2626','#facc15','#111827','#16a34a','#7c3aed','#f97316'],dim=o.dim??.2;
 const N=rows.reduce((a,r)=>a+r.n,0);
 // low-poly on purpose: from the seats' distance a 6-sided torso and a 20-face head read the same as smooth ones, at a tenth of the cost
 const body=new THREE.CylinderGeometry(.17,.24,.8,6,1);body.translate(0,.42,0);const head=new THREE.IcosahedronGeometry(.15,0);head.translate(0,.98,0);
 const B=new THREE.InstancedMesh(body,new THREE.MeshStandardMaterial({roughness:.9}),N),Hd=new THREE.InstancedMesh(head,new THREE.MeshStandardMaterial({roughness:.8}),N);
 const base=[],m4=new THREE.Matrix4(),q=new THREE.Quaternion(),s=new THREE.Vector3(1,1,1),col=new THREE.Color(),skin=['#8d5524','#c68642','#e0ac69','#5c3a1e','#f1c27d'];let k=0;
 for(const r of rows)for(let i=0;i<r.n;i++){if(Math.random()<.07)continue;const p=r.at((i+Math.random()*.6)/r.n);p.x+=rand(-.08,.08);q.setFromEuler(new THREE.Euler(0,(r.face||0)+rand(-.3,.3),0));const sc=rand(.9,1.08);
  base.push({p:p.clone(),q:q.clone(),sc,ph:Math.random()*6.28,amp:rand(.5,1.2)});m4.compose(p,q,s.set(sc,sc,sc));B.setMatrixAt(k,m4);Hd.setMatrixAt(k,m4);
  B.setColorAt(k,col.set(pal[Math.floor(Math.random()*pal.length)]).multiplyScalar(dim*rand(.7,1.3)));Hd.setColorAt(k,col.set(skin[Math.floor(Math.random()*skin.length)]).multiplyScalar(dim*1.2));k++}
 B.count=Hd.count=k;B.castShadow=false;scene.add(B,Hd);let hype=0,settle=false;const p2=new THREE.Vector3();
 return {cheer(x=1){hype=Math.max(hype,x)},
  update(t,dt){hype=Math.max(0,hype-dt*.35);
   // only move the fans while they're cheering (a still crowd costs nothing), and settle them once when it ends
   if(hype>.02||settle){settle=hype>.02;for(let i=0;i<k;i++){const b=base[i];const j=hype*b.amp*Math.max(0,Math.sin(t*9+b.ph))*.45;p2.copy(b.p);p2.y+=j;m4.compose(p2,b.q,s.set(b.sc,b.sc,b.sc));B.setMatrixAt(i,m4);Hd.setMatrixAt(i,m4)}
    B.instanceMatrix.needsUpdate=Hd.instanceMatrix.needsUpdate=true}}}}
