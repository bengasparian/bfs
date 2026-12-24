// BFS 3D: the engine under the arcade games (three.js r160, vendored). One stage per game: a renderer with filmic tone
// mapping, soft shadows, image-based lighting and bloom; touch and mouse input as swipes; a broadcast-style score bug, big
// calls and tips; sound made on the fly with WebAudio; rigged athletes posed by pointing each body segment where it should go;
// uniforms, helmets and faces worn on the skeleton; instanced crowds; levels and personal bests kept on the device.
// Quality steps down by itself on a device that can't keep up, so phones stay smooth.
import * as ME from './me.js';
import {quality,choose,guess} from './quality.js';
import {quick,pose as posing} from './bones.js';
import {farBody,weld} from './far.js';
import {built as shaders} from './built.js';
import * as PAD from './pad.js';
import {pausing} from './pause.js';
export {weld};
import {settle,bodyOf,selfContact,contacts,overlap,ballIn,legTo,readNow,calm,empty} from './contact.js';
import {ragdoll,remember,step as fallStep,faults} from './ragdoll.js';
import * as THREE from 'three';
import {GLTFLoader} from '../vendor/three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from '../vendor/three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from '../vendor/three/examples/jsm/utils/SkeletonUtils.js';
import {Lens} from './lens.js';
import * as M from './cloth.js';
import * as FRAME from './frame.js';
import {twist} from './twist.js';
import {joints as human} from './joints.js';
import * as FACE from './faces.js';
import {broadcast} from './hud.js';
import {crowd,seatMat,turfMat,blades,floorMat,mirror,surroundings,glare,nightSky,hour,sky,daylight,soccerBall,netTexture} from './venue.js';
{const k='tonemapping_pars_fragment',c=THREE.ShaderChunk[k],q=/vec3 CustomToneMapping\(\s*vec3 color\s*\)\s*\{[^}]*\}/;if(!q.test(c))console.warn('BFS arcade: tone mapping text changed');
 THREE.ShaderChunk[k]=c.replace(q,'vec3 CustomToneMapping(vec3 color){float L=dot(color,vec3(.2126,.7152,.0722));color=max(mix(vec3(L),color,1.08),vec3(0.));return AgXToneMapping(pow(color/.1,vec3(1.31))*.1);}')}
export {crowd,seatMat,turfMat,blades,floorMat,glare,nightSky,hour,sky,daylight,soccerBall,netTexture};
import {RoomEnvironment} from '../vendor/three/examples/jsm/environments/RoomEnvironment.js';
export {THREE};

export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const lerp=(a,b,t)=>a+(b-a)*t;
export const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
export const rand=(a,b)=>a+Math.random()*(b-a);

// ------------------------------------------------------------------ textures drawn on a canvas
export function canvasTex(w,h,draw,o={}){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});/* (kept in ordinary memory: a picture drawn on the graphics chip makes the game wait a tenth of a second every time it changes) */draw(x,w,h);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
 if(o.repeat){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(o.repeat[0],o.repeat[1])}return t}
// a shape that gives way while the game runs (ropes, nets, a ball's trail) does it in the vertex shader, from a few numbers. Sending the shape itself again made the
// graphics chip stop for up to half a second, and taking turns between four buffers made it worse (measured: 18 freezes in 160 seconds of boxing against 0)
export function gives(o,uniforms,head,body,key){const f=m=>{m.onBeforeCompile=q=>{Object.assign(q.uniforms,uniforms);q.vertexShader=head+'\n'+q.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+body)};m.customProgramCacheKey=()=>key;return m};
 f(o.material);if(o.isMesh)o.customDepthMaterial=f(new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking}));return uniforms}
// a net's back (a flat sheet h high): .set(how deep, where across, how high), and s is how wide the dent is
export function netGives(o,h,s){return gives(o,{uDent:{value:new THREE.Vector3()}},'uniform vec3 uDent;',`{vec2 d=vec2(position.x-uDent.y,position.y+${(h/2).toFixed(4)}-uDent.z);transformed.z-=uDent.x*exp(-dot(d,d)/${s.toFixed(4)});}`,'net'+h+'/'+s).uDent.value}
// the line behind a ball through the n places in p (x, y, z after each other)
export function tail(n,p,look){const g=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(Array.from({length:n*3},(_,i)=>i%3?0:i/3),3)),l=new THREE.Line(g,new THREE.LineBasicMaterial(look));
 gives(l,{uTail:{value:p}},`uniform vec3 uTail[${n}];`,'transformed=uTail[int(position.x+.5)];','tail'+n);l.frustumCulled=false;l.visible=false;return l}
export function noise(c,w,h,a=.05,n=4000,rgb='255,255,255'){for(let i=0;i<n;i++){c.fillStyle=`rgba(${rgb},${Math.random()*a})`;const s=Math.random()*2+.5;c.fillRect(Math.random()*w,Math.random()*h,s,s)}}

const CALM=()=>{try{return matchMedia('(prefers-reduced-motion:reduce)').matches}catch(e){return false}};
// ------------------------------------------------------------------ sound, made on the fly (no files)
let AC=null,MUTE=false,HUSH=false;try{MUTE=localStorage.getItem('bfs3dmute')==='1'}catch(e){}
const ac=()=>{if(!AC){try{AC=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}}if(HUSH)return null;/* (paused: a cheer that was on its way stays quiet) */if(AC&&AC.state==='suspended')AC.resume();return AC};
function env(g,t0,a,d,v){g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(v,t0+a);g.gain.exponentialRampToValueAtTime(.0001,t0+a+d)}
function tone(f,d=.15,v=.2,type='sine',f2){const A=MUTE?null:ac();if(!A)return;const o=A.createOscillator(),g=A.createGain(),t=A.currentTime;o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);env(g,t,.005,d,v);o.connect(g).connect(A.destination);o.start(t);o.stop(t+d+.05)}
function hiss(d=.4,v=.2,lo=400,hi=3000,a=.02){const A=MUTE?null:ac();if(!A)return;const n=Math.floor(A.sampleRate*(d+a)),b=A.createBuffer(1,n,A.sampleRate),x=b.getChannelData(0);for(let i=0;i<n;i++)x[i]=Math.random()*2-1;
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
 post:()=>{tone(1250,.5,.16,'triangle',1180);tone(2400,.3,.05,'sine')},
 // a ringside bell, a glove through the air, a glove on a glove or a jaw
 bell:(n=1)=>{for(let i=0;i<n;i++)setTimeout(()=>{tone(1180,1.3,.16,'triangle',1172);tone(2790,.7,.05,'sine');hiss(.02,.2,2000,9000,.001)},i*330)},
 whoosh:(v=1)=>hiss(.13,.045*v,500,2600,.05),
 pad:(v=1,bl)=>{hiss(bl?.05:.07,.30*v,bl?250:160,bl?1700:2600,.001)}};

// ------------------------------------------------------------------ levels and bests (kept on this device)
export const LEVELS=['Rookie','Pro','All-Star','MVP','Legend'];
// every level is open from the start; a game keeps a win-loss record at each one
export const lvD=lv=>(clamp(lv,1,5)-1)/4;            // 0 at Rookie, 1 at Legend
export function career(id){let c=null;try{c=JSON.parse(localStorage.getItem('bfs3d_'+id))}catch(e){}c=c&&typeof c==='object'?c:{};c.top=clamp(+c.top||1,1,5);c.best=c.best||{};c.plays=+c.plays||0;c.wl=c.wl&&typeof c.wl==='object'?c.wl:{};return c}
// wins, losses and draws at one level (or at all of them), as words
export const wlOf=(c,lv)=>{const w=[0,0,0];for(const k in c.wl)if(!lv||+k===lv)(Array.isArray(c.wl[k])?c.wl[k]:[]).forEach((x,i)=>{if(i<3)w[i]+=+x||0});return w[0]+w[1]+w[2]?`${w[0]}-${w[1]}${w[2]?'-'+w[2]:''}`:''};

// ------------------------------------------------------------------ the stage
// Faces, hair and gear are shared by all games, and three.js leaves a note on each of them for every renderer that drew it. A game that is over takes
// its notes back, or it could never be cleared from memory (tests/ten.py)
let NOTES=null;{const E=THREE.EventDispatcher.prototype,add=E.addEventListener,rem=E.removeEventListener;
 E.addEventListener=function(t,f){if(t==='dispose'&&NOTES){let q=NOTES.get(this);if(!q)NOTES.set(this,q=new Set());q.add(f)}add.call(this,t,f)};E.removeEventListener=function(t,f){if(t==='dispose'&&NOTES){const q=NOTES.get(this);if(q&&q.delete(f)&&!q.size)NOTES.delete(this)}rem.call(this,t,f)}}
const forgetNotes=N=>{if(NOTES===N)NOTES=null;for(const [o,q] of N)for(const f of q)o.removeEventListener('dispose',f);N.clear()};
export async function stage(el,opt={}){const notes=NOTES=new Map();
 const wrap=document.createElement('div');wrap.className='a3wrap';el.innerHTML='';el.appendChild(wrap);
 const low=/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent),pipe=choose(low,window.__bfs3dQ),FULL=pipe==='full';let pr=1;
 const renderer=new THREE.WebGLRenderer({antialias:!FULL,powerPreference:'high-performance'});
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=FULL?THREE.AgXToneMapping:THREE.CustomToneMapping;/* (without the lens pass its contrast is part of the tone mapping) */renderer.toneMappingExposure=(opt.exposure||1)*1.12;   // the way film and broadcast cameras take light: strong colours fall off toward white instead of glowing like paint
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=FULL?THREE.PCFSoftShadowMap:THREE.PCFShadowMap;renderer.shadowMap.autoUpdate=false;wrap.appendChild(renderer.domElement);
 const scene=new THREE.Scene();scene.background=new THREE.Color(opt.bg||'#05070f');
 // how much of the surroundings each surface reflects, set the moment it joins the scene (never later: that showed as the players
 // darkening in the middle of a game). Players keep more of it (envMul), so they stand out from the field; lamps (plain bright
 // materials) are pushed past white so they glow.
 const envI=opt.envI??1,add0=scene.add.bind(scene);const lit=o=>o.traverse(n=>{if(n.material)[].concat(n.material).forEach(m=>{const U=m.userData;
  if('envMapIntensity' in m&&!U.envSet){m.envMapIntensity=Math.min(1,envI*(U.envMul??1));U.envSet=1}
  if(m.isMeshBasicMaterial&&!m.map&&!m.transparent&&!U.lamp&&m.color.r+m.color.g+m.color.b>2.4){m.color.multiplyScalar(3.2);U.lamp=1}})});
 scene.add=(...o)=>{o.forEach(lit);return add0(...o)};
 if(opt.env)scene.environment=surroundings(renderer,opt.env,opt.ground||'#22301f');else{const pm=new THREE.PMREMGenerator(renderer);scene.environment=pm.fromScene(new RoomEnvironment(renderer),.04).texture}
 const camera=new THREE.PerspectiveCamera(opt.fov||50,1,.05,600);const S0={fov:opt.fov||50,hfov:opt.hfov||0};  // hfov: the narrowest side-to-side view, so portrait phones still see the target
 let lens=null,foc=0;const look={...opt.lens};
 if(FULL){lens=new Lens(renderer,scene,camera,guess(renderer.getContext(),low)>=3,opt.bloom??.3);Object.assign(lens.o,look);lens.o.con+=.24}
 const ui=document.createElement('div');ui.className='a3ui';ui.innerHTML=`<div class="a3bug"><b></b><span></span></div><div class="a3call"><b></b><small></small></div><div class="a3tip"></div><button class="a3psb" type="button" aria-label="Pause"><i></i><i></i></button>`;wrap.appendChild(ui);
 const fit=()=>{S._resized=true;const w=wrap.clientWidth||el.clientWidth||360,h=wrap.clientHeight||el.clientHeight||640;renderer.setSize(w,h,false);if(lens)lens.setSize(w*pr,h*pr);
  camera.aspect=w/h;camera.fov=baseFov();camera.updateProjectionMatrix()};
 const baseFov=()=>S0.hfov?Math.max(S0.fov,2*Math.atan(Math.tan(S0.hfov*Math.PI/360)/camera.aspect)*180/Math.PI):S0.fov;
 const ro=new ResizeObserver(fit);ro.observe(wrap);
 const S={scene,camera,renderer,ui,look:lens?lens.o:look,focus:null,t:0,alive:true,onFrame:null,onDown:null,onMove:null,onUp:null,onKey:null,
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
  // a different lens: fov top to bottom, and the narrowest side-to-side view
  lens(f,h=0){S0.fov=f;S0.hfov=h;S._fov=null;camera.fov=baseFov();camera.updateProjectionMatrix()},
  shake(a){if(!CALM())shk=Math.max(shk,a);PAD.rumble(90+a*900,Math.min(1,.3+a*5))},
  // a true reflection for a polished floor at y = 0 (drawn at full quality only): pass what must not appear in it
  mirror(...hide){const m=mirror(S);m.hide=hide;S._mir=m;return m},
  // phone vibration (ignored where unsupported, and when the sound is muted)
  haptic(p){PAD.rumble([].concat(p).reduce((a,b)=>a+b,0)*1.4,[].concat(p)[0]>30?.7:.35);try{if(!MUTE&&navigator.vibrate)navigator.vibrate(p)}catch(e){}},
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
  // a countdown in the corner (a shot clock, a play clock): S.clock(8,()=>...) starts it, S.clock(0) takes it down
  clock(sec,cb,label='CLOCK'){let c=ui.querySelector('.a3clk');if(!c){c=document.createElement('div');c.className='a3clk';ui.appendChild(c);ticks.push({tick(){if(!S._clk)return;const l=S._clk.end-S.t,n=Math.max(0,Math.ceil(l));if(n!==S._clk.n){S._clk.n=n;c.querySelector('b').textContent=n;c.classList.toggle('hot',n<=3);if(n<=3&&n>0)SND.tone(880,.05,.05)}if(l<=0){const f=S._clk.cb;S.clock(0);f()}}})}
   if(!sec||window.__bfs3dAuto){S._clk=null;c.classList.remove('show');return}S._clk={end:S.t+sec,cb,n:-1};c.innerHTML=`<b></b><span>${label}</span>`;c.classList.add('show')},
  // the first miss in the first game somebody ever plays of each kind is a free one: true means take that attempt again
  again(missed){if(!missed||S._again||!S._first)return false;S._again=true;S.call('THAT ONE WAS FREE','gold','First miss of your first game. Go again');return true},
  // lives: hearts in the corner
  lives(n,max){let c=ui.querySelector('.a3lives');if(!c){c=document.createElement('div');c.className='a3lives';ui.appendChild(c)}c.innerHTML=Array.from({length:max},(_,i)=>`<i class="${i<n?'on':''}"></i>`).join('')},
  // a hold-to-charge meter (more control than a sweep): it fills while you hold, from empty to full in o.fill seconds, then keeps
  // creeping into the red; let go inside the green. Returns the value (0..1.15) when you let go. zones: [[from,to,'green'|'amber'|'red'],...] on a 0..1.15 scale
  charge(o={}){const el=document.createElement('div');el.className='a3pow a3chg';el.innerHTML='<div class="tr"></div><i class="f"></i><span></span>';ui.appendChild(el);let on=false,t0=0,val=0;const MX=1.15;
   const C={el,lingers:false,fill:o.fill||.9,label:o.label||'POWER',
    zones(z){el.querySelectorAll('.zn').forEach(x=>x.remove());const tr=el.querySelector('.tr');for(const [a,b,k] of z){const d=document.createElement('b');d.className='zn '+(k||'green');d.style.left=(a/MX*100)+'%';d.style.width=((b-a)/MX*100)+'%';tr.appendChild(d)}},
    show(){el.classList.add('show');el.querySelector('span').textContent=C.label;el.querySelector('.f').style.left='0%'},
    start(){on=true;t0=S.t;val=0;C.show()},
    stop(){on=false;const v=val;C.lingers=true;setTimeout(()=>{el.classList.remove('show');C.lingers=false},450);return v},hide(){on=false;C.lingers=false;el.classList.remove('show')},get on(){return on},get value(){return val},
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
   const sides=cam.aspect>1.1?[o.side||0,(o.side||0)*1.8+.0001,(o.side||0)*2.6+.0001,(o.side||0)*3.4+.0001,...(o.wide?[o.side*4.6,o.side*6]:[])]:[o.side||0];
   // a wide screen is short: a slightly wider lens there beats standing far away (the player ends up bigger on screen)
   const fovs=o.fovs||(cam.aspect>1.1?[fov0,fov0+8,fov0+16]:[fov0,fov0+6,fov0+12]);   // o.wide: how much the width of the target counts next to the size of the player (a longer lens from further back pulls the goal closer), with the player standing clear of its middle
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
    if(ok){const sz=(pr(head).y-pr(p).y);let gw=0;if(o.wide){const xs=T.map(q=>pr(q).x);gw=(Math.max(...xs)-Math.min(...xs))*o.wide-Math.max(0,.24-Math.abs(pr(head).x-(Math.max(...xs)+Math.min(...xs))/2))*5}const sc=-sz-gw+(o.wide?0:(fv-fov0)*.004)+Math.abs(an)*.12-(o.high?hh*.012:0);if(!best||sc<best.sc)best={sc,pos:cam.position.clone(),look,fv}}}}}   // the biggest player that still fits, as straight behind him as possible
   if(best){cam.position.copy(best.pos);cam.lookAt(best.look);cam.fov=best.fv;cam.updateProjectionMatrix();S._fov=best.fv}else{cam.fov=fov0;cam.updateProjectionMatrix();S._fov=null}S._look=best?best.look:null;return best},
  confetti(p,n=120,cols=['#ff4fd8','#22d3ee','#facc15','#ffffff']){if(CALM())return;for(let i=0;i<n&&conf.length<600;i++){const m=new THREE.Mesh(cgeo,new THREE.MeshBasicMaterial({color:cols[i%cols.length],side:THREE.DoubleSide}));m.material.userData.lamp=1;m.position.copy(p);scene.add(m);
   conf.push({m,v:new THREE.Vector3(rand(-3,3),rand(2,7),rand(-3,3)),r:new THREE.Vector3(rand(-9,9),rand(-9,9),rand(-9,9)),l:rand(1.6,2.6)})}},
  stop(){if(!S.alive)return;S.alive=false;later.length=0;if(window.__bfs3dCur===S){CREW.clear();GEN++;empty()}S._unpause&&S._unpause();if(window.__bfs3dCur===S)window.__bfs3dCur=null;ro.disconnect();S._unkey();try{if(lens)lens.dispose();if(S._mir)S._mir.dispose&&S._mir.dispose();scene.traverse(o=>{if(o.isInstancedMesh)o.dispose()});renderer.dispose();renderer.forceContextLoss()}catch(e){}forgetNotes(notes);wrap.remove()},
  intro(o){return new Promise(res=>{const C=career(o.id);S._first=!C.plays&&!window.__bfs3dAuto;if(window.__bfs3dAuto){res(o.level||1);return}
   const d=document.createElement('div');d.className='a3intro';const start=clamp(C.last||1,1,5);const line=k=>o.ramp?o.ramp[k-1]:'Every level is open. Each one is harder than the last.';
   // the same start screen as the games with ways to play (web3d/modes.js): levels and Play on one side, how to play on the other
   d.innerHTML=`<div class="a3ibox m3box"><div class="m3l"><small>${o.sport}</small><h3>${o.title}</h3>${o.note?`<p class="m3dd">${o.note}</p>`:''}
    <div class="a3r"><div class="a3lv" role="radiogroup" aria-label="Difficulty">${LEVELS.map((n,k)=>`<button type="button" data-lv="${k+1}" class="${k+1===start?'on':''}"><b>${n}</b><i class="m3dots">${'<s></s>'.repeat(k+1)}</i><span>${wlOf(C,k+1)||(C.best[k+1]!=null&&o.id==='fd'?'Best '+C.best[k+1]:'New')}</span></button>`).join('')}</div>
    <p class="m3lvd">${line(start)}</p><div class="m3go"><button class="a3go" type="button">Play</button></div></div></div>
    <details class="m3how" open><summary>How to play</summary><ul>${o.how.map(h=>`<li>${h}</li>`).join('')}${o.touch&&S.touch?`<li class="a3tb">${o.touch}</li>`:''}</ul>${o.keys&&!S.touch?`<div class="a3keys">${o.keys.map(([k,t])=>`<span>${k.split(' ').map(x=>`<kbd>${x}</kbd>`).join('')}<i>${t}</i></span>`).join('')}</div>`:''}</details></div>`;
   ui.appendChild(d);let lv=start;
   d.querySelectorAll('[data-lv]').forEach(b=>b.onclick=e=>{e.stopPropagation();if(b.disabled)return;lv=+b.dataset.lv;d.querySelectorAll('[data-lv]').forEach(x=>x.classList.toggle('on',x===b));d.querySelector('.m3lvd').innerHTML=line(lv)});
   d.querySelector('.a3go').onclick=e=>{e.stopPropagation();d.remove();ac();res(lv)}})},
  // a game played at a level: r 1 won, 0 drawn, -1 lost
  record(id,lv,r){const C=career(id);C.plays++;C.last=lv;const w=Array.isArray(C.wl[lv])?C.wl[lv].map(x=>+x||0):[0,0,0];w[r>0?0:r<0?1:2]++;C.wl[lv]=w;try{localStorage.setItem('bfs3d_'+id,JSON.stringify(C))}catch(e){}return `Your record at ${LEVELS[lv-1]}: ${wlOf(C,lv)}.`},
  // a game with a score of its own (Flappy Dunk)
  best(id,lv,score){const C=career(id),prev=C.best[lv];C.plays++;C.last=lv;if(prev==null||score>prev)C.best[lv]=score;try{localStorage.setItem('bfs3d_'+id,JSON.stringify(C))}catch(e){}return prev==null?` Your first at ${LEVELS[lv-1]}.`:score>prev?` New best at ${LEVELS[lv-1]}. The old one was ${prev}.`:` Your best at ${LEVELS[lv-1]}: ${prev}.`}};
 ui.querySelector('.a3psb').onclick=e=>{e.stopPropagation();S.pause(true)};S.sound=on=>{MUTE=!on;try{localStorage.setItem('bfs3dmute',MUTE?'1':'0')}catch(x){}if(!MUTE)ac()};
 // input: everything is a press, a drag and a release, in canvas pixels with a time stamp
 let path=[];const P=e=>{const r=renderer.domElement.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top,w:r.width,h:r.height,t:S.t}};
 const cv=renderer.domElement;cv.style.touchAction='none';
 cv.addEventListener('pointerdown',e=>{ac();try{cv.setPointerCapture(e.pointerId)}catch(x){}const p=P(e);path=[p];S.onDown&&S.onDown(p)});
 cv.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&S.onHover)S.onHover(P(e));if(!path.length)return;const p=P(e);path.push(p);if(path.length>200)path.shift();if(S.skill&&e.pointerType!=='mouse'&&!path.fl){const a=path[0],dx=p.x-a.x,dy=a.y-p.y,l=Math.hypot(dx,dy);if(l>34){path.fl=1;if(p.t-a.t<.45){S.haptic(8);S.skill(dx/l,dy/l)}}}S.onMove&&S.onMove(p,path)});
 // where a point of the world is on the screen, and where the pointer is on a wall of the world facing us at depth z: both as the last
 // frame really drew it (the lens and the camera's step back included), so a marker sits exactly under the pointer
 const VP=new THREE.Matrix4(),IV=new THREE.Matrix4();let drawn=false;const vp=()=>{if(!drawn){camera.updateMatrixWorld();VP.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);IV.copy(VP).invert()}};
 S._drawn=()=>{VP.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);IV.copy(VP).invert();drawn=true};S.cut=()=>{drawn=false};
  // everybody is somewhere else now (a new possession, a faceoff): a cut through black, as on television, never men who jump across the floor
  S.blink=()=>{S.cut();if(window.__bfs3dFast)return;let d=S._dip;if(!d){d=S._dip=document.createElement('div');d.style.cssText='position:absolute;inset:0;background:#05080d;opacity:0;pointer-events:none;z-index:0';ui.prepend(d)}d.style.transition='none';d.style.opacity=1;void d.offsetWidth;S.after(()=>{d.style.transition='opacity .30s ease-out';d.style.opacity=0},80)};
 S.screen=v=>{vp();const p=v.clone().applyMatrix4(VP),w=cv.clientWidth,h=cv.clientHeight;return {x:(p.x+1)/2*w,y:(1-p.y)/2*h,w,h}};
 S.onWall=(p,z=0)=>{vp();const x=p.x/p.w*2-1,y=1-p.y/p.h*2,a=new THREE.Vector3(x,y,-1).applyMatrix4(IV),b=new THREE.Vector3(x,y,1).applyMatrix4(IV),k=(z-a.z)/(b.z-a.z);return a.lerp(b,k)};
 S.cursor=c=>{cv.style.cursor=c||''};
 const up=e=>{if(!path.length)return;const p=P(e);path.push(p);const pp=path;path=[];S.onUp&&S.onUp(p,pp)};
 cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
 // buttons and keys. S.act = {label, down(), up()} is the game's main action (space bar or Enter on a computer; on a touch screen a
 // round button under the right thumb, so the left thumb is free to aim or skate). S.act2 is a second one (Shift, or a second
 // button). S.axis() reads the arrow keys or WASD: x right, y up, both -1..1. hint: what the intro says about them
 /* the skill stick, the same in every game: the right stick, I J K L, or a flick on the right of a touch screen. A game sets S.skill=(x,y)=>{},
    called once for every flick (x right, y up, length 1); S.rs() is where the stick is held now. S.sprint(): Q, the right trigger, or the thumb
    pushed past the ring of the touch stick. S.energy(0..1 or null) shows how much running is left in him */
 const HELD=new Set(),TOUCH=window.__bfs3dTouch??matchMedia('(pointer:coarse)').matches;S.touch=TOUCH;
 const keyAxis=()=>({x:(HELD.has('ArrowRight')||HELD.has('KeyD')?1:0)-(HELD.has('ArrowLeft')||HELD.has('KeyA')?1:0),y:(HELD.has('ArrowUp')||HELD.has('KeyW')?1:0)-(HELD.has('ArrowDown')||HELD.has('KeyS')?1:0)});
 // the thumb stick (touch screens only): S.stick() puts it up at the lower left; the whole lower left of the screen is its touch area,
 // so it jumps to wherever the thumb lands and goes home when it is let go. Push it a little to go slowly, all the way for full speed.
 // S.stick(false) hides it. S.axis() reads it like the arrow keys, but with everything in between
 const J={x:0,y:0,on:false,used:false,el:null};S.joy=J;
 S.stick=(show=true,small)=>{if(!TOUCH)return;if(!J.el){const z=document.createElement('div');z.className='a3jz';z.innerHTML='<div class="a3joy" aria-hidden="true"><b></b><i></i></div>';ui.insertBefore(z,ui.firstChild);J.el=z;const bs=z.firstChild,kn=bs.lastChild,R=52;let id=null,cx=0,cy=0;
   const home=()=>{id=null;J.on=J.over=false;J.x=J.y=0;bs.classList.remove('on','full');bs.style.transform='';kn.style.transform=''};
   const mv=e=>{let dx=e.clientX-cx,dy=e.clientY-cy,l=Math.hypot(dx,dy);if(l>R*1.5){cx+=dx*(1-R*1.5/l);cy+=dy*(1-R*1.5/l);const b=bs._h;bs.style.transform=`translate(${cx-b[0]}px,${cy-b[1]}px)`;dx=e.clientX-cx;dy=e.clientY-cy;l=Math.hypot(dx,dy)}   // the base follows a thumb that runs off it
    const k=l>R?R/l:1;kn.style.transform=`translate(${dx*k}px,${dy*k}px)`;const m=clamp((Math.min(l,R)/R-.16)/.72,0,1);J.x=l?dx/l*m:0;J.y=l?-dy/l*m:0;const f=m>=1;if(f&&!bs.classList.contains('full'))S.haptic(6);bs.classList.toggle('full',f);J.over=l>R*1.28;bs.classList.toggle('run',J.over)};
   z.addEventListener('pointerdown',e=>{if(id!=null)return;e.preventDefault();e.stopPropagation();ac();id=e.pointerId;try{z.setPointerCapture(id)}catch(x){}const r=bs.getBoundingClientRect();bs._h=[r.left+r.width/2,r.top+r.height/2];cx=e.clientX;cy=e.clientY;if(Math.hypot(cx-bs._h[0],cy-bs._h[1])<R){cx=bs._h[0];cy=bs._h[1]}bs.style.transform=`translate(${cx-bs._h[0]}px,${cy-bs._h[1]}px)`;J.on=J.used=true;bs.classList.add('on');mv(e)});
   z.addEventListener('pointermove',e=>{if(e.pointerId===id)mv(e)});const end=e=>{if(e.pointerId===id)home()};z.addEventListener('pointerup',end);z.addEventListener('pointercancel',end);z.addEventListener('contextmenu',e=>e.preventDefault());J.home=home}
  J.el.classList.toggle('show',!!show);J.el.classList.toggle('small',!!small);   // small: only the stick itself takes the touch, where the rest of the screen is for dragging and flicking
  if(!show)J.home()};
 S.axis=()=>J.on?{x:J.x,y:J.y}:PAD.axis()||keyAxis();
 S.rs=()=>{const p=PAD.skill();if(p&&(p.x||p.y))return p;const x=(HELD.has('KeyL')?1:0)-(HELD.has('KeyJ')?1:0),y=(HELD.has('KeyI')?1:0)-(HELD.has('KeyK')?1:0),l=Math.hypot(x,y)||1;return {x:x/l,y:y/l}};
 let TQ=0;S.sprint=()=>{const q=HELD.has('KeyQ')||!!J.over||!!TQ;TQ=0;return q};let rsOn=false,rsT=0,en=null;
// a tap counts however short it was: a key that went down is remembered until it has been used
 let TAP={};S._skill=now=>{if(!S.skill){TAP={};return}const pd=PAD.active(),tap=!pd&&(TAP.KeyI||TAP.KeyJ||TAP.KeyK||TAP.KeyL);let r;if(pd)r=S.rs();else if(S.skillPad)return;else{const k=c=>TAP[c]||HELD.has(c)?1:0;r={x:k('KeyL')-k('KeyJ'),y:k('KeyI')-k('KeyK')}}const l=Math.hypot(r.x,r.y);if(rsOn){if(l<.35)rsOn=false;if(!tap)return;rsOn=false;rsT=0}if(l<.62){rsT=0;TAP={};return}
  rsT=rsT||now;if(now-rsT<28&&!pd)return;/* two keys pressed together are one slanting flick */rsOn=true;rsT=0;TAP={};ac();S.skill(r.x/l,r.y/l)};
 S.energy=v=>{if(v==null){if(en)en.hidden=true;return}if(!en){en=document.createElement('div');en.className='a3en';en.setAttribute('aria-hidden','true');en.innerHTML='<i></i>';ui.appendChild(en)}en.hidden=false;const w=Math.round(clamp(v,0,1)*100);if(en._w!==w){en._w=w;en.firstChild.style.transform=`scaleX(${w/100})`;en.classList.toggle('low',v<.25)}};
 const fire=(a,on)=>{const A=S[a];if(!A||A.off||ui.querySelector('.a3intro'))return;ac();if(on){A._on=true;A.down&&A.down()}else if(A._on){A._on=false;A.up&&A.up()}};
 const which=c=>S.keys&&S.keys[c]||(c==='Space'||c==='Enter'?'act':c==='ShiftLeft'||c==='ShiftRight'?'act2':null);   // S.keys={KeyJ:'jab'}: more actions of a game's own
 const kd=e=>{if(!S.alive||e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test((e.target||{}).tagName||''))return;const go=ui.querySelector('.a3go');
  if(go){if(e.code==='Enter'||e.code==='Space'){e.preventDefault();if(!e.repeat)go.click()}return}
  if(/^(Arrow(Left|Right|Up|Down)|Key[WASD])$/.test(e.code)){e.preventDefault();HELD.add(e.code);S.onArrow&&!e.repeat&&S.onArrow(e.code)}
  else if(e.code==='KeyQ'||S.skill&&!S.skillPad&&/^Key[IJKL]$/.test(e.code)){HELD.add(e.code);if(!e.repeat){TAP[e.code]=1;if(e.code==='KeyQ')TQ=1}e.preventDefault()}
  const a=which(e.code);if(a&&(S[a]||a==='act'&&S.onKey)){e.preventDefault();if(!e.repeat){if(S[a])fire(a,true);else S.onKey()}}};
 const ku=e=>{HELD.delete(e.code);const a=which(e.code);if(a&&S[a])fire(a,false)},kb=()=>{HELD.clear();fire('act',false);fire('act2',false);if(S.keys)for(const c in S.keys)fire(S.keys[c],false)};
 addEventListener('keydown',kd);addEventListener('keyup',ku);addEventListener('blur',kb);S._unkey=()=>{removeEventListener('keydown',kd);removeEventListener('keyup',ku);removeEventListener('blur',kb)};
 // S.pads([{a:'act',label:'SHOOT'},...]) puts the thumb buttons up (touch screens only); S.pad('act',{label,off}) changes one
 S._acts={};S.pads=L=>{S._acts={};for(const q of L)S._acts[q.a]={label:q.label};if(!TOUCH)return;ui.querySelectorAll('.a3pad').forEach(b=>b.remove());ui.classList.add('haspads');for(const q of L){const b=document.createElement('button');b.type='button';b.className='a3pad '+q.a;b.dataset.a=q.a;b.textContent=q.label;const dn=e=>{e.preventDefault();e.stopPropagation();try{b.setPointerCapture(e.pointerId)}catch(x){}b.classList.add('on');S.haptic(8);fire(q.a,true)},up_=e=>{e.preventDefault();b.classList.remove('on');fire(q.a,false)};
   b.addEventListener('pointerdown',dn);b.addEventListener('pointerup',up_);b.addEventListener('pointercancel',up_);b.addEventListener('contextmenu',e=>e.preventDefault());ui.appendChild(b)}};
 S.pad=(a,o)=>{const q=S._acts[a];if(q)Object.assign(q,o);const b=ui.querySelector('.a3pad.'+a);if(b){if(o.label)b.textContent=o.label;if(o.off!=null)b.classList.toggle('off',!!o.off)}};
 // effects
 const later=[];S.after=(f,ms)=>{if(S.netted&&S.netted())return setTimeout(f,ms);later.push({f,t:ms/1000})};
  const cgeo=new THREE.PlaneGeometry(.06,.1),conf=[],ticks=[],late=[];broadcast(S,late);let tsc=1,slowUntil=0,shk=0;
 // what is drawn, step by step (quality.js); nothing here rebuilds a shader
 let shN=1,frames=0;const QY=quality(S,{pipe,low,fix:window.__bfs3dQ,gl:renderer.getContext(),apply:q=>{pr=Math.max(.4,Math.min(window.devicePixelRatio||1,FULL?1.75:low?1.6:1.5)*q.res);renderer.setPixelRatio(pr);HALF=q.cpu>0&&!!S.warm;if(lens)lens.on={ao:q.ao,dof:q.dof,bloom:q.bloom};
  shN=q.sh;S._mirOn=FULL&&!!q.mir;scene.traverse(o=>{const k=o.userData.thin;if(k)o.geometry.instanceCount=Math.round(k*q.crowd)});fit()}});S.q=QY;
  if(window.__bfs3dCur&&window.__bfs3dCur!==S)window.__bfs3dCur.stop();window.__bfs3dCur=S;S.opt=opt;pausing(S,{kb,ac,get sound(){return !MUTE},hush:on=>{HUSH=on;if(AC&&AC.state!=='closed')on?AC.suspend():AC.resume()}});CREW.clear();GEN++;S.clipping=()=>{const o=overlap([...CREW]);if(S.ballIs&&S.ballIs[0].visible)o.ball=ballIn([...CREW],S.ballIs[0].position,S.ballIs[1]);return o};S.hover=()=>[...CREW].filter(a=>a.obj.parent&&a.obj.visible&&!a.rag).map(a=>({y:a.sole(true),mv:a.mv?a.mv.name:'',at:a.obj.position.toArray(),a}));   // how far each man's lower sole is off the ground, for the tests
 S.tick=()=>ticks.forEach(p=>p.tick());S.apart=dt=>{const C=[...CREW],R=C.filter(a=>a.rag&&a.obj.parent);if(R.length){fallStep(R.map(a=>a.rag),dt,C.filter(a=>!a.rag&&a.obj.visible&&a._near));for(const a of R)selfContact(a)}if(!window.__noContact){if(S.warm)warmUp(C,dt);contacts(C,dt);if(S.warm)for(const a of C)if(a._bs){a._of.subVectors(a.obj.position,a._bs).setY(0);if(a._of.lengthSq()>.36)a._of.setLength(.6);a._af.copy(a.obj.position)}}settle(C);calm(C,dt);for(const a of R){a.afterContact();if(a.dyn)M.swing(a,dt)}};S.faults=()=>[...CREW].filter(a=>a.rag).map(a=>faults(a.rag));   // one 3D game at a time; the play page stops it through this
 let last=performance.now(),busy=0,built=0,primes=0,primedAt=0;let shown=false,up_t=0;renderer.domElement.style.opacity=0;   // nothing shows until the camera has been put somewhere
 const loop=now=>{if(!S.alive)return;const raw=Math.max(0,(now-last)/1000);last=now;/* (never below 0: a frame's own time can lie a little before the moment the loading ended) */let dt=Math.min(.05,raw);
  // the first thing, once a game has put everything in place: every shader is built side by side, away from the game, and every picture sent
  // to the graphics chip, so nothing has to stop for it later. The game waits behind its curtain until that is done
  if(built<2){if(!built&&(S.onFrame||ui.querySelector('.a3intro'))){built=1;QY.put();ready().then(()=>{built=2;last=performance.now()})}if(built<2){requestAnimationFrame(loop);return}}
  PAD.poll(now);if(!S.paused&&!ui.querySelector('.a3intro'))S._skill(now);if(S.paused&&!S.netted()){if(S._resized){S._resized=false;paint(0)}requestAnimationFrame(loop);return}
   if(later.length){const g=Math.min(raw,.25);for(const q of later)q.t-=g;const due=later.filter(q=>q.t<=0);for(const q of due){const i=later.indexOf(q);if(i>=0){later.splice(i,1);q.f()}}if(!S.alive)return}
   const t0=performance.now();if(shown)QY.tick(raw,busy);
  // what nobody can see is not drawn: lashes and teeth of men further off, eyes of men who are only specks, half the layers of their hair
  if(frames%6===0){const k=Math.tan(camera.fov*Math.PI/360);for(const a of CREW){if(!a.obj.parent)continue;const d=camera.position.distanceTo(a.obj.position)*k,P=a.parts,px=1.85/(2*d)*renderer.domElement.height,lim=window.__bfs3dFar??([80,140,200][QY.cpu]||80);   /* (__bfs3dFar: for the tests) */
   if(a.far)a.far(px<(a.small?lim*1.12:lim));if(a.small)continue;for(const n of ['lash','teeth','strap'])if(P[n])P[n].visible=d<4.2;if(P.eye)P.eye.visible=d<8;const h=a.hairM;if(h){const n=h.geometry.index.count,L=h.userData.layers||1;h.geometry.drawRange.count=Infinity;h.visible=d<16;if(L>4&&d>4.2)h.onBeforeRender=()=>{h.geometry.drawRange.count=n/L*Math.ceil(L*.6)};else if(L>4)h.onBeforeRender=()=>{h.geometry.drawRange.count=Infinity}}}}

  if(S.t>slowUntil)tsc=lerp(tsc,1,Math.min(1,dt*6));dt*=tsc;S.t+=dt;frames++;
  for(let k=window.__bfs3dFast||0;k>0&&S.alive;k--){S.t+=.025;ticks.forEach(p=>p.tick());S.onFrame&&S.onFrame(.025,S.t)}   // test hook: a whole game in a minute
  ticks.forEach(p=>p.tick());
  try{S.onFrame&&S.onFrame(dt,S.t);S.apart(dt)}catch(err){console.error(err)}
  late.forEach(p=>p.tick());
  if(S.onFrame&&primed!==scene.children.length&&(primed<0||!shown||S.t-primedAt>2&&primes<3)){primes++;primedAt=S.t;prime()}
  if(!shown&&(S.onFrame||ui.querySelector('.a3intro'))&&(up_t+=Math.min(.05,raw))>(S.onFrame?.32:.9)){shown=true;QY.tune(()=>{renderer.shadowMap.needsUpdate=true;paint(0)},()=>{const g=renderer.getContext();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,_px)});last=performance.now();   // (once everybody has moved out of the pose he was modelled in)
   renderer.domElement.style.transition='opacity .25s';renderer.domElement.style.opacity=1}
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
   const base=S._fov||baseFov(),MX=S.maxFov||Math.min(76,base+8),want=Math.min(MX,Math.max(base,2*Math.atan(need)*180/Math.PI)),mt=Math.tan(MX*Math.PI/360);
   S._dolly=clamp((S._dolly||0)+(need>mt*1.01?dt*3:need<mt*.9?-dt*1.5:0),0,6);
   if(Math.abs(want-camera.fov)>.05){camera.fov=shown?lerp(camera.fov,want,Math.min(1,dt*(want>camera.fov?8:2.5))):want;camera.updateProjectionMatrix()}}catch(e){}}
  let sv=null;if(shk>.001){sv=camera.position.clone();camera.position.add(new THREE.Vector3(rand(-1,1),rand(-1,1),rand(-1,1)).multiplyScalar(shk));shk*=Math.pow(.02,dt)}
  if(window.__bfs3dFast&&frames%20){requestAnimationFrame(loop);return}
  renderer.shadowMap.needsUpdate=frames%shN===0;paint(dt);S._drawn();if(sv)camera.position.copy(sv);if(dolly0)camera.position.copy(dolly0);
  busy=(performance.now()-t0)/1000;requestAnimationFrame(loop)};
 // everything in the scene drawn once, seen or not, with its shadow, before it is needed: a shader or a picture that is only sent when its owner
 // first comes into view stops the game for a tenth of a second. The real picture is drawn over it in the same frame
 let primed=-1;const prime=()=>{const n=scene.children.length;if(primed===n)return;primed=n;const V=[],lamp=o=>{let y=false;o.traverse(q=>{if(q.isLight)y=true});return y};scene.traverse(o=>{if(o.isLight||o.isCamera||!o.visible&&lamp(o))return;V.push([o,o.visible,o.frustumCulled]);o.visible=true;o.frustumCulled=false});
  try{renderer.shadowMap.needsUpdate=true;const f=S.focus;S.focus=null;paint(0);S.focus=f}catch(e){console.warn(e)}for(const [o,v,c] of V){o.visible=v;o.frustumCulled=c}};
 const _px=new Uint8Array(4),paint=S.paint=dt=>{if(S._mir){if(S._mirOn&&frames%2===0)S._mir.render();S._mir.on.value=S._mirOn?1:0}if(FULL){const f=S.focus?S.focus()||0:0,F=f>0?f:400;foc=foc?lerp(foc,F,Math.min(1,dt*4)):F;lens.focus=foc>300?0:foc;lens.render()}else renderer.render(scene,camera)};
 const ready=async()=>{if(!MUTE)ac();/* (starting the sound takes a tenth of a second: here, not at the first whistle) */try{camera.updateMatrixWorld();const spare=new THREE.Mesh(cgeo,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));spare.visible=false;add0(spare);/* (confetti) */const T=new Set();scene.traverse(o=>{for(const m of o.material?[].concat(o.material):[]){if(!m)continue;for(const k in m)if(m[k]&&m[k].isTexture)T.add(m[k]);const U=m.uniforms||m.userData&&m.userData.uni;for(const k in U||{})if(U[k]&&U[k].value&&U[k].value.isTexture)T.add(U[k].value)}});
  await Promise.race([Promise.all([...T].map(t=>t.ready)),new Promise(r=>setTimeout(r,6000))]);const rt=renderer.getRenderTarget();if(lens)renderer.setRenderTarget(lens.main);const go=shaders(renderer,scene,camera,()=>S.alive);renderer.setRenderTarget(rt);await Promise.race([go,new Promise(r=>setTimeout(r,25000))]);
  for(const t of T)if(!t.isRenderTargetTexture&&t.image&&(t.image.data||t.image.width))renderer.initTexture(t)}catch(e){console.warn(e)}};
 fit();requestAnimationFrame(loop);return S}

// ------------------------------------------------------------------ athletes
const _dv=new THREE.Vector3(),_tq=new THREE.Quaternion(),_up=new THREE.Vector3(0,1,0),_ik1=new THREE.Vector3(),_ik2=new THREE.Vector3();

// each sport's athlete, in his uniform and gear (research/athlete_build.py): the parts are named and dressed below
const GLB={};const loadGLB=(b='base')=>GLB[b]||(GLB[b]=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(new URL(`../assets3d/pro_${b}.glb`,import.meta.url).href).catch(()=>b==='base'?Promise.reject(new Error('no athlete model')):loadGLB('base')));
// sliding feet first, the way it is done: down on the seat and one hip, the lower leg folded under the other knee, the top leg out in front with the toes up,
// leaning back on one hand. t: seconds since he went down, up: 0 to 1 as he comes up over the folded leg. x, z: where his hips are
const SL_D={Spine:[.10,.74,-.66],Head:[.02,1,-.02],RightUpLeg:[-.10,.10,1],RightLeg:[.02,-.12,1],RightFoot:[-.05,.75,.62],LeftUpLeg:[.52,.05,.84],LeftLeg:[-.92,-.01,-.36]},SL_H={hL:[.42,-.13,-.40],hR:[-.52,.62,-.02]},
 SL_U={Spine:[0,1,.50],Head:[0,1,.12],RightUpLeg:[-.14,-.10,1],RightLeg:[0,-1,-.05],RightFoot:[0,-.1,1],LeftUpLeg:[.16,-1,.16],LeftLeg:[-.05,-.35,-1]},SL_L=['Left','Right'].flatMap(s=>[[s+'Foot',.07],[s+'ToeBase',.03],[s+'Leg',.06],[s+'UpLeg',.105],[s+'ForeArm',.045],[s+'Hand',.035]]);
export function slideFeet(a,{x,y=0,z,yaw,t,up=0,dt}){const e=u=>{u=Math.min(1,Math.max(0,u));return u*u*(3-2*u)},an=.92*e(t/.24)*(1-e(up)),c=Math.cos(an),s=Math.sin(an),k=e((up-.12)/.6),L=(v,o=0)=>[v[0],v[1]*c-v[2]*s+o,v[1]*s+v[2]*c],P={ground:false,gL:.05,gR:.25,eL:[1,-.1,-.6],eR:[-1,-.3,-.4]};
 for(const n in SL_D)P[n]=L(SL_D[n].map((v,i)=>v+(SL_U[n][i]-v)*k));for(const n in SL_H)P[n]=L(SL_H[n].map((v,i)=>v+([n==='hL'?.34:-.24,-.02,.34][i]-v)*k),.95);a.balance=false;a.ground=false;a.rate=t<.3?20:14;setPose(a,P,1);
 const O=a.obj,h=.95*s;O.position.set(x+Math.sin(yaw)*h,y,z+Math.cos(yaw)*h);O.rotation.set(0,yaw,0);O.rotateX(-an);a.update(dt);O.updateMatrixWorld(true);let lo=9;for(const [n,q] of SL_L)if(a.bones[n])lo=Math.min(lo,a.bones[n].getWorldPosition(SL_V).y-q);O.position.y+=y-lo;O.updateMatrixWorld(true)}
const SL_V=new THREE.Vector3();
export function slideOver(a,yaw){a.ground=true;a.obj.rotation.set(0,yaw,0);a.settle&&a.settle(.28)}
export const BUILD={football:'football',basketball:'basketball',soccer:'soccer',keeper:'soccer',hockey:'hockey',goalie:'goalie',baseball:'baseball',pitcher:'baseball',boxing:'boxing'};
// which bone each bone points at (a segment's direction runs from the bone to this child)
const CHILD={Hips:'Spine',Spine:'Spine1',Spine1:'Spine2',Spine2:'Neck',Neck:'Head',Head:'HeadTop_End',
 LeftShoulder:'LeftArm',LeftArm:'LeftForeArm',LeftForeArm:'LeftHand',LeftHand:'LeftHandMiddle1',RightShoulder:'RightArm',RightArm:'RightForeArm',RightForeArm:'RightHand',RightHand:'RightHandMiddle1',
 LeftUpLeg:'LeftLeg',LeftLeg:'LeftFoot',LeftFoot:'LeftToeBase',RightUpLeg:'RightLeg',RightLeg:'RightFoot',RightFoot:'RightToeBase'};
const CHAIN=['Spine','Spine1','Spine2','Neck','Head','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'];
const _a=new THREE.Vector3(),_b=new THREE.Vector3(),_q=new THREE.Quaternion(),_q2=new THREE.Quaternion(),_pq=new THREE.Quaternion(),_id=new THREE.Quaternion(),_ow=new THREE.Quaternion();
function aimBones(ath,only,mw=0){const C=ath.cur;let any=false;for(const n in C)if(C[n].w>.002){any=true;break}if(!any)return;ath.obj.updateMatrixWorld(true);ath.obj.getWorldQuaternion(_ow);
 for(const n of CHAIN){const e=C[n],k_=only&&!only.has(n)?1-mw:1;if(!e||e.w*k_<=.002)continue;const b=ath.bones[n],c=ath.bones[CHILD[n]];if(!b||!c)continue;
  b.getWorldPosition(_a);c.getWorldPosition(_b);const cur=_b.sub(_a).normalize();const want=_a.copy(e.d).applyQuaternion(_ow);
  _q.setFromUnitVectors(cur,want);_q2.copy(_id).slerp(_q,clamp(e.w*k_,0,1));
  b.getWorldQuaternion(_pq);_pq.premultiply(_q2);b.parent.getWorldQuaternion(_q);b.quaternion.copy(_q.invert().multiply(_pq));b.updateMatrixWorld(true);
  const F=ath.pose[n+'F'],kf=n+'F_w';if(F||ath[kf]>.01){ath[kf]=(ath[kf]||0)+((F?ath.tw:0)-(ath[kf]||0))*.25;const f0=ath[n+'F_']||(ath[n+'F_']=new THREE.Vector3());if(F)f0.set(...F);b.getWorldQuaternion(_pq);const ax=c.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(_a)).normalize(),fr=new THREE.Vector3(0,0,1).applyQuaternion(_q.copy(ath.T0[n]).invert()).applyQuaternion(_pq),w=f0.clone().applyQuaternion(_ow);
   fr.addScaledVector(ax,-fr.dot(ax));w.addScaledVector(ax,-w.dot(ax));if(fr.lengthSq()>.001&&w.lengthSq()>.01){fr.normalize();w.normalize();_q2.setFromAxisAngle(ax,Math.atan2(_b.crossVectors(fr,w).dot(ax),fr.dot(w))*ath[kf]);_pq.premultiply(_q2);b.parent.getWorldQuaternion(_q);b.quaternion.copy(_q.invert().multiply(_pq));b.updateMatrixWorld(true)}}}}
// real recorded moves (assets3d/moves.json, research/moves_build.py): how far each bone has turned from the T-pose, 40 times a second
// each sport's own moves are in assets3d/moves_<sport>.json (research/moves_sports.py), fetched only by the games that use them
const MV={},ALL={bones:[],moves:{}};const loadMoves=(f='moves')=>MV[f]||(MV[f]=fetch(new URL(`../assets3d/${f}.json`,import.meta.url)).then(r=>r.json()).then(j=>{const nb=j.bones.length;ALL.bones=j.bones;for(const k in j.moves){const m=j.moves[k],b=atob(m.d),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);
 const a=new Int16Array(u.buffer),N=m.n*nb;if(m.q3){m.q=new Float32Array(N*4);for(let i=0;i<N;i++){const x=a[i*3]/32767,y=a[i*3+1]/32767,z=a[i*3+2]/32767;m.q[i*4]=x;m.q[i*4+1]=y;m.q[i*4+2]=z;m.q[i*4+3]=Math.sqrt(Math.max(0,1-x*x-y*y-z*z))}m.h=Float32Array.from(a.subarray(N*3),x=>x/4096)}
  else{m.q=Float32Array.from(a.subarray(0,N*4),x=>x/32767);m.h=Float32Array.from(a.subarray(N*4),x=>x/4096)}m.d=null;ALL.moves[k]=m}return ALL}).catch(()=>ALL));
// the same move done left-handed ('jumper_m'): everything reflected across the middle of his body, left bones for right
const mirrored=name=>{const M0=ALL.moves[name.slice(0,-2)];if(!M0)return null;const B=ALL.bones,nb=B.length,sw=B.map(n=>B.indexOf(n.startsWith('Left')?'Right'+n.slice(4):n.startsWith('Right')?'Left'+n.slice(5):n)),m={...M0,q:new Float32Array(M0.q.length),h:Float32Array.from(M0.h,(x,i)=>i%3?x:-x)};
 for(let i=0;i<m.n;i++)for(let b=0;b<nb;b++){const s=(i*nb+sw[b])*4,d=(i*nb+b)*4;m.q[d]=M0.q[s];m.q[d+1]=-M0.q[s+1];m.q[d+2]=-M0.q[s+2];m.q[d+3]=M0.q[s+3]}
 if(m.v)m.v=[-m.v[0],m.v[1]];return ALL.moves[name]=m};
const getMove=n=>ALL.moves[n]||(n&&n.endsWith('_m')?mirrored(n):null);
// the wrist of a jump shot (the recordings have no finger or wrist markers to speak of): laid back under the ball, snapped through as it goes, left
// hanging in the follow-through, then let go. rel: when the ball leaves, against the key moment
const flick=rel=>{const st=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};return [['RightHand',[1,0,0],t=>{t-=rel;return -.95*st(-.42,-.20,t)*(1-st(-.035,.055,t))+1.05*st(-.035,.055,t)*(1-st(.42,.70,t))}],['LeftHand',[1,0,0],t=>{t-=rel;return -.35*st(-.42,-.20,t)*(1-st(.02,.25,t))}]]};
const FLICK={jumper:flick(-.10),setshot:flick(-.02),pullup:flick(-.03),jumper2:flick(-.02),freethrow:flick(0)};
const ARMS=new Set(['LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand']);const TOP=new Set([...ARMS,'Spine','Spine1','Spine2','Neck','Head']),ARMR=new Set([...ARMS].filter(n=>n[0]==='R'));
const _m1=new THREE.Quaternion(),_m2=new THREE.Quaternion(),_m3=new THREE.Quaternion(),_v1=new THREE.Vector3(),_v2=new THREE.Vector3(),_v3=new THREE.Vector3();
const CASTER=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false});
export async function athlete(kit={}){
 const [g,moves]=await Promise.all([loadGLB(kit.build),loadMoves(),...(kit.moves||[]).map(k=>loadMoves('moves_'+k))]);const model=SkeletonUtils.clone(g.scene);const obj=new THREE.Group();obj.add(model);quick(obj);
 const parts={},parts0=!!model.getObjectByName('caster');model.traverse(n=>{if(!n.isMesh)return;const nm=n.name.replace(/_\d+$/,'');if(nm!=='caster')parts[nm]=n;n.castShadow=nm!=='eye'&&nm!=='visor'&&nm!=='lash'&&nm!=='teeth';n.receiveShadow=nm!=='visor';n.frustumCulled=false;
  if(nm==='caster'){n.material=CASTER;n.castShadow=true;n.receiveShadow=false;/* drawn into the shadow only */n.onBeforeRender=()=>{n.geometry.drawRange.count=0};n.onAfterRender=()=>{n.geometry.drawRange.count=Infinity};return}
   if(parts0)n.castShadow=false;const m=kit.mats&&kit.mats[nm];if(m){n.material=m;n.visible=true;if(n.geometry.attributes._rest)(m.defines??={}).NEWB=1}else n.visible=false});
  let PL=null;model.traverse(n=>{if(n.userData&&n.userData.player)PL=n.userData});      // a man built on his own body (research/player_glb.py)
 if(kit.man)await FACE.putFace(parts,...kit.man.is);
 const bones={};model.traverse(n=>{if(n.isBone)bones[n.name.replace(/^mixamorig:?/,'')]=n});
 // the T-pose: every bone's turn and place in his own frame, before anything moves him
 model.updateMatrixWorld(true);const T0={},P0={},L0={};for(const n in bones){T0[n]=bones[n].getWorldQuaternion(new THREE.Quaternion());P0[n]=bones[n].getWorldPosition(new THREE.Vector3());L0[n]=bones[n].quaternion.clone()}
  // his own bones and girths, from his height and weight (frame.js)
  const FR=kit.kg&&!PL?FRAME.build(model,bones,P0,T0,FRAME.frameOf(P0,kit.pattern||kit.build,180*(kit.tall||1),kit.kg,kit.fat,kit.ub)):null,legK=PL?PL.leg:FR?FR.legK:1;if(FR)for(const n in FR.J)P0[n].copy(FR.J[n]);let hipOut=null;
 const frame=bones.Hips.parent;bones.Hips.__T0=T0;if(PL)twist(bones,(parts.shirt||parts.skin).skeleton,T0,P0);      // the hips hang from this (it carries the model's own turn and scale)
 // fingers: how far each hand is closed (0 flat, 1 a fist), curled about the axis that brings the fingertips to the palm
 const FING=[];for(const sd of ['Left','Right'])for(const f of ['Thumb','Index','Middle','Ring','Pinky'])for(const k of [1,2,3]){const n=sd+'Hand'+f+k,b=bones[n];if(!b)continue;const L=sd==='Left';
  const ax=f==='Thumb'?new THREE.Vector3(.75,L?.35:-.35,L?-.4:.4).normalize():new THREE.Vector3(0,0,L?-1:1);FING.push({b,sd:L?'L':'R',base:L0[n],ax:ax.applyQuaternion(T0[n].clone().invert()),a:f==='Thumb'?[.25,.5,.5][k-1]:[1.25,1.6,1.1][k-1]*(f==='Index'?.93:f==='Pinky'?1.08:1)})}
 const mixer=new THREE.AnimationMixer(model);const acts={};for(const c of g.animations)acts[c.name]=mixer.clipAction(c);let cur=null;
 const ath={_n:0,_odd:!!(odd++&1),obj,model,bones,dyn:kit.dyn,live:kit.live,mixer,parts,T0,pose:{},cur:{},w:0,tw:0,drop:0,tdrop:0,gear:[],frame_:FR,own:PL,lift:kit.lift||0,grip:{L:.22,R:.22},_grip:{L:.22,R:.22},
  // play a recorded move. o.at: where in it to start (seconds before its key moment: the release, the contact, the strike), o.rate:
  // speed, o.hold: stay on the last frame, o.root: how much of his travel to keep (0..1), o.fade: seconds to blend in
  move(name,o={}){const m=getMove(name);if(!m){ath.mv=null;return false}if(ath.mv&&ath.mv.w>.5&&!o.cut&&!o.snap)ath.snap(o.fade??.15);if(o.snap)o.cut=true;ath.mv={m,name,skip:o.skip==='arms'?ARMS:o.skip==='armR'?ARMR:o.skip==='top'?TOP:o.skip||null,t:(o.at??-m.key/m.fps)+m.key/m.fps,rate:o.rate??1,w:ath.mv?ath.mv.w:0,fade:o.fade??.15,hold:o.hold,root:o.root??1,end:(o.end??1e9)+m.key/m.fps,out:false};if(o.cut||ath._from)ath.mv.w=1;return true},
  // a recorded stride that repeats (a dribble, a slide, a sprint), run at the pace he is really moving: s in metres a second. phase
  // carries over from one gait to the next, so the feet never stutter when he speeds up
  gait(name,s,o={}){const m=getMove(name);if(!m)return false;const V=ath.mv,sp=m.v?Math.hypot(m.v[0],m.v[1]):0,rate=o.rate??(sp>.3?clamp(s/sp,.55,o.max||1.75):1);if(V&&V.name===name&&!V.out){V.rate=rate;V.skip=o.skip==='arms'?ARMS:o.skip==='armR'?ARMR:o.skip==='top'?TOP:null;return true}
   const u=V&&V.m.loop?V.t/((V.m.n-1)/V.m.fps):0,keep=V?V.w:0;if(V)ath.snap(o.fade??.18);/* (a pose he is still coming out of goes on fading: he does not jump into his stride) */ath.mv={m,name,skip:o.skip==='arms'?ARMS:o.skip==='armR'?ARMR:o.skip==='top'?TOP:null,t:u*(m.n-1)/m.fps,rate,w:V||ath._from?1:0,fade:o.fade??.18,hold:true,root:0,end:1e9,out:false,loop:true};return true},
  // the ball under a recorded dribble: it leaves the hand at the bottom of the push, hits the floor, and comes back up into the palm
  dribble(ball,dt,F){const V=ath.mv,T=(V.m.n-1)/V.m.fps,ph=(V.t/T-(V.m.rel||0)/(V.m.n-1)+1)%1,air=clamp(.40*V.rate/T,.42,.66),h=bones[V.name.endsWith('_m')?'LeftHandMiddle1':'RightHandMiddle1'].getWorldPosition(_v1);h.y-=.115;
   if(ph<air){if(!F||F.p>ph)F={x:h.x,y:h.y,z:h.z,b:0};const u=ph/air,q=_v2.set(lerp(F.x,h.x,u),u<.5?lerp(F.y,.12,u*2*(.62+.76*u)):lerp(.12,h.y,(u*2-1)*(1.38-.38*(u*2-1))),lerp(F.z,h.z,u)).addScaledVector(_v3.set(Math.sin(obj.rotation.y),0,Math.cos(obj.rotation.y)),.48*u*(1-u));if(u>.5&&!F.b){F.b=1;tone(92,.05,.10,'sine',60)}ball.position.lerp(q,1-Math.exp(-dt*46));F.p=ph}
   else{ball.position.lerp(h,1-Math.exp(-dt*46));F=null}ball.rotation.x-=dt*6;return F},
  // remember exactly how and where he is now; whatever he does next grows out of it over fade seconds, even if obj is moved in between
  snap(fade=.25){obj.updateMatrixWorld(true);ath._from={q:moves.bones.map(n=>bones[n]&&bones[n].quaternion.clone()),h:bones.Hips.getWorldPosition(new THREE.Vector3()),r:bones.Hips.getWorldQuaternion(new THREE.Quaternion()),x:0,fade}},
  // the recorded move is over: he stands where it left him and goes on from there
  settle(fade=.4){if(!ath.mv)return;ath.snap(fade);const h=ath._from.h;ath.mv=null;obj.position.x=h.x;obj.position.z=h.z},
  // where one of his bones will be at a moment of a recorded move, in the world, as he stands now (the release point, the contact)
  at(name,t,bone){const k=[ath.mv,ath._gw,model.position.y],F=ath._from,q=moves.bones.map(n=>bones[n]&&bones[n].quaternion.clone()),h=bones.Hips.position.clone();ath.mv=null;ath.move(name,{at:t,rate:0,hold:true,cut:true});model.position.y=ath.lift;playMove(0);const v=bones[bone].getWorldPosition(new THREE.Vector3());
   [ath.mv,ath._gw,model.position.y]=k;ath._from=F;moves.bones.forEach((n,i)=>{if(q[i])bones[n].quaternion.copy(q[i])});bones.Hips.position.copy(h);model.updateMatrixWorld(true);return v},
  moveOut(fade=.25){if(ath.mv){ath.mv.out=true;ath.mv.fade=fade}},
  play(name,fade=.2){const a=acts[name];if(!a||cur===a)return;a.reset().setEffectiveWeight(1).fadeIn(fade).play();if(cur)cur.fadeOut(fade);cur=a},
  // feet match the ground: a walk below a jog, then the run, each at the speed he is really moving
  stride(s,back=false,fade=.14){const sl=ath._sl?s<.62:s<.38;ath._sl=sl;if(sl){ath.play('idle',fade);mixer.timeScale=1;return}const w=ath._wk?s<2.7:s<2.2;ath._wk=w;ath.play(w?'walk':'run',fade);mixer.timeScale=(back?-1:1)*(w?clamp(s/1.45,.5,1.9):clamp(s/6.2,.42,1.5))},
  stopAnim(){if(cur){cur.fadeOut(.15);cur=null}},
  // momentum: he leans into a cut or a start and back against a stop, as far as it takes to stay over his feet (tan = a/g)
  lean(dt){const M=ath._mo||(ath._mo={p:null,v:new THREE.Vector3(),a:new THREE.Vector3(),x:0,z:0,vx:0,vz:0});if(dt<=0)return;if(!M.p||M.p.distanceToSquared(obj.position)>1.2){M.p=obj.position.clone();M.v.set(0,0,0);M.a.set(0,0,0)}
   _v1.copy(obj.position).sub(M.p).divideScalar(dt);_v1.y=0;M.p.copy(obj.position);const k=1-Math.exp(-dt*16);_v2.copy(M.v);M.v.lerp(_v1,k);_v2.subVectors(M.v,_v2).divideScalar(dt);M.a.lerp(_v2,1-Math.exp(-dt*9));
   const on=ath.balance===false||ath.mv||ath.pose.ground===true?0:1,y=obj.rotation.y,c=Math.cos(y),s=Math.sin(y),af=M.a.x*s+M.a.z*c,al=M.a.x*c-M.a.z*s,sp=M.v.length();
   // a spring carries the lean, so he overshoots a hair and settles, the way weight does
   const tx=on*clamp(Math.atan(af/9.81)*.75+Math.min(.10,sp*.012)*(af>-2?1:0),-.26,.34),tz=on*clamp(-Math.atan(al/9.81)*.85,-.38,.38);const n=Math.max(1,Math.ceil(dt/.012)),h=dt/n;for(let q=0;q<n;q++){M.vx+=((tx-M.x)*130-M.vx*17)*h;M.x+=M.vx*h;M.vz+=((tz-M.z)*130-M.vz*17)*h;M.z+=M.vz*h}
   model.rotation.x=M.x;model.rotation.z=M.z},
  // eyes on the ball: his head and neck turn to ath.look (a point in the world) as far as a neck goes
  gaze(dt){const L=ath.look,G=ath._gz||(ath._gz={y:0,p:0});const H=bones.Head,N=bones.Neck;if(!H||!N)return;let y=0,p=0;if(L){H.getWorldPosition(_v1);_v1.subVectors(L,_v1);const d=Math.hypot(_v1.x,_v1.z);if(d>.3){y=Math.atan2(_v1.x,_v1.z)-obj.rotation.y;y=Math.atan2(Math.sin(y),Math.cos(y));y=Math.abs(y)>2.3?0:clamp(y,-1.15,1.15);p=clamp(Math.atan2(_v1.y,d),-.6,.5)}}
   const k=1-Math.exp(-dt*9);G.ty=y;G.y+=(y-G.y)*k;G.p+=(p-G.p)*k;if(Math.abs(G.y)+Math.abs(G.p)<.01){if(ath._gb)for(const g of ath._gb)g.on=false;return}const GB=ath._gb||(ath._gb=[N,H].map(b=>({b,on:false,was:new THREE.Quaternion(),to:new THREE.Quaternion()})));let gi=0;obj.getWorldQuaternion(_ow);const rt=_v2.set(1,0,0).applyQuaternion(_ow);
   for(const [B,f] of [[N,.4],[H,.6]]){const g=GB[gi++];g.was.copy(B.quaternion);g.on=true;B.getWorldQuaternion(_pq);_q.setFromAxisAngle(_up,G.y*f);_q2.setFromAxisAngle(_v3.copy(rt),-G.p*f);_pq.premultiply(_q2).premultiply(_q);B.parent.getWorldQuaternion(_q2);B.quaternion.copy(_q2.invert().multiply(_pq));g.to.copy(B.quaternion);B.updateMatrixWorld(true)}
   // no neck bends further than this off the chest, whatever the recording and the look add up to
   const C=bones.Spine2||bones.Spine1;if(C){_v1.set(0,1,0).applyQuaternion(H.getWorldQuaternion(_pq));_v2.set(0,1,0).applyQuaternion(C.getWorldQuaternion(_q));const w=_v1.angleTo(_v2);const bk=_v3.set(0,0,1).applyQuaternion(_m2.copy(T0.Head).invert()).applyQuaternion(H.getWorldQuaternion(_m1)).y>0?.62:1.0;/* (further forward than back) */if(w>bk){_v3.crossVectors(_v1,_v2).normalize();_pq.copy(_m1).premultiply(_q2.setFromAxisAngle(_v3,w-bk));H.parent.getWorldQuaternion(_q2);H.quaternion.copy(_q2.invert().multiply(_pq));GB[1].to.copy(H.quaternion);H.updateMatrixWorld(true)}}},
  // physics takes him: knocked down, tackled, knocked out (web3d/ragdoll.js). rise() gives him back to the recordings
  fallDown(o={}){if(ath.rag)return ath.rag;ath.pose={};ath.cur={};ath.tw=0;ath._gw=0;return ragdoll(ath,o)},
  up(){ath.rag=null;ath._was=ath._is=null;ath._from=null},
  rise(fade=.35){if(!ath.rag)return;ath.snap(fade);ath.rag=null;ath._was=ath._is=null},
  // up off the floor, recorded: over his hands if he went down on his front, sitting up first if he is on his back. The recording is laid
  // exactly where he lies. o.rate: how quickly, o.cut: seconds of lying there to leave out. Gives back how long it takes; then settle()
  getUp(o={}){if(!ath.rag&&!o.any)return 0;obj.updateMatrixWorld(true);const H=bones.Hips,hp=H.getWorldPosition(new THREE.Vector3()),nk=bones.Neck.getWorldPosition(new THREE.Vector3()).sub(hp),fr=_v3.set(0,0,1).applyQuaternion(_m1.copy(T0.Spine1).invert()).applyQuaternion(bones.Spine1.getWorldQuaternion(_m2)),n=fr.y>0?'upb':'upf',m=getMove(n);ath.snap(o.fade??.4);const F=ath._from;ath.rag=null;ath._was=ath._is=null;ath._mo=null;model.rotation.x=model.rotation.z=0;if(!m)return 0;
   const cut=o.cut??.5,at=cut-m.key/m.fps,rate=o.rate||1;obj.position.set(0,0,0);obj.rotation.set(0,0,0);obj.updateMatrixWorld(true);const h=ath.at(n,at,'Hips'),k=ath.at(n,at,'Neck').sub(h),yaw=Math.atan2(nk.x,nk.z)-Math.atan2(k.x,k.z);obj.rotation.y=yaw;h.applyAxisAngle(_up,yaw);obj.position.set(hp.x-h.x,0,hp.z-h.z);ath.move(n,{at,rate,hold:true,cut:true});F.up=true;ath._from=F;return ((m.n-1)/m.fps-cut)/rate},
  // (when the processor is what is slow, a man who is only a speck moves his limbs on every second frame, in games that put everybody down
  // afresh each frame: his place on the field is still right on every one)
  update(dt){if(HALF&&ath.small&&!ath.rag&&ath._n>=3){ath._owed=(ath._owed||0)+dt;if(ath._odd=!ath._odd)return;dt=ath._owed}ath._owed=0;posing(true);try{ath._step(dt)}finally{posing(false)}},
  _step(dt){if(ath.alive&&obj.visible&&!ath.small){ath.alive(dt);ath.warm(dt)}if(ath.rag)return;ath.lean(dt);if(ath._gb)for(const g of ath._gb)if(g.on&&g.b.quaternion.equals(g.to))g.b.quaternion.copy(g.was);/* (the turn of his head comes off first: a recording that stands still does not write his neck again, and the turns would add up) */mixer.update(dt);if(FR){const H=bones.Hips.position;/* the clips were made for one length of leg: his hips ride as high as his own legs hold them */if(!hipOut||!H.equals(hipOut)){H.copy(frame.worldToLocal(model.localToWorld(model.worldToLocal(frame.localToWorld(_v1.copy(H))).multiplyScalar(legK))));(hipOut||(hipOut=new THREE.Vector3())).copy(H)}}
   // poses blend in and out smoothly (about a tenth of a second), so every move reads as motion, not a snap
   // (his first three frames go straight there: he is never drawn easing out of the arms-wide stance the model is built in)
    const fresh=ath._n<3,k=fresh?1:1-Math.exp(-dt*(ath.rate||16));if(fresh){ath._n++;if(ath.mv&&!ath._from)ath.mv.w=1}ath.drop+=(ath.tdrop-ath.drop)*k;model.position.y=ath.lift-ath.drop;
   ath.twH=(ath.twH||0)+(((ath.pose.twH||0)*ath.tw)-(ath.twH||0))*k;ath.twC=(ath.twC||0)+(((ath.pose.twC||0)*ath.tw)-(ath.twC||0))*k;
   for(const n of CHAIN){const t=ath.pose[n],c=ath.cur[n];if(!t&&!c)continue;
    if(!c){ath.cur[n]={d:new THREE.Vector3(...t).normalize(),w:fresh?ath.tw:0};continue}
    if(t){c.d.lerp(_a.set(t[0],t[1],t[2]).normalize(),k).normalize();c.w+=(ath.tw-c.w)*k}else{c.w+=(0-c.w)*k;if(c.w<.002)delete ath.cur[n]}}
   // the twist goes on before the limbs are aimed, so the legs and arms still point where the pose says (feet stay planted)
   // the twist is applied to the bone's own (animated or resting) turn each frame, never on top of last frame's twist: when no
   // animation clip rewrites the bone, its turn from last frame is put back first, so a kick can't wind him round in circles
   for(const[bn,tw]of[['Hips',ath.twH||0],['Spine1',ath.twC||0]]){const b=bones[bn];if(!b)continue;const T=ath._tw||(ath._tw={});const r=T[bn];
    if(r&&b.quaternion.equals(r.out))b.quaternion.copy(r.base);
    if(Math.abs(tw)<=.002){T[bn]=null;continue}
    const base=b.quaternion.clone();_tq.setFromAxisAngle(_up,tw);b.quaternion.premultiply(_tq);T[bn]={base,out:b.quaternion.clone()}}
   const early=ath.mv&&ath.mv.skip;if(early)playMove(dt);   // legs and trunk from the recording, arms from the pose: the recording goes on first
   // hands placed by two-bone IK: a pose can say where each hand goes (hR, hL, in his own frame, metres from his feet) and
   // which way the elbow points (eR, eL); the arms are worked out from that every frame, so two hands can hold one bat
   for(const sd of ['R','L']){const T=ath.pose['h'+sd];const key='_h'+sd;
    if(!T){ath[key]=null;continue}const want=_a.set(...T);if(!ath[key])ath[key]=want.clone();else ath[key].lerp(want,k);
    const side=sd==='R'?'Right':'Left',A=bones[side+'Arm'],F=bones[side+'ForeArm'],H=bones[side+'Hand'];if(!A||!F||!H)continue;
    if(!ath._len)ath._len={};if(!ath._len[sd]){A.getWorldPosition(_b);F.getWorldPosition(_ik1);const a=_b.distanceTo(_ik1);H.getWorldPosition(_ik2);ath._len[sd]=[a,_ik1.distanceTo(_ik2)]}
    const [la,lb]=ath._len[sd];obj.updateMatrixWorld(true);A.getWorldPosition(_b);const Sw=_b.clone(),Tw=obj.localToWorld(ath.pose.ride&&bones.Spine2?ath[key].clone().add(obj.worldToLocal(bones.Spine2.getWorldPosition(new THREE.Vector3()))).sub(P0.Spine2):ath[key].clone());/* (ride: held to his chest, so it goes where his chest goes) */
    const u=Tw.clone().sub(Sw);const d=clamp(u.length(),Math.abs(la-lb)+.01,la+lb-.002);u.normalize();
    obj.getWorldQuaternion(_ow);const pole=new THREE.Vector3(...(ath.pose['e'+sd]||[sd==='R'?-.3:.3,-1,-.1])).applyQuaternion(_ow);
    pole.sub(u.clone().multiplyScalar(pole.dot(u))).normalize();
    const ca=(la*la+d*d-lb*lb)/(2*la*d),sa=Math.sqrt(Math.max(0,1-ca*ca));const E=Sw.clone().addScaledVector(u,la*ca).addScaledVector(pole,la*sa);
    obj.getWorldQuaternion(_ow);const inv=_ow.clone().invert();const ua=E.clone().sub(Sw).normalize().applyQuaternion(inv),uf=Tw.clone().sub(E).normalize().applyQuaternion(inv);
    ath.pose[side+'Arm']=[ua.x,ua.y,ua.z];ath.pose[side+'ForeArm']=[uf.x,uf.y,uf.z]}
   // a held bat (or stick) can follow the pose's own direction for it, blended like everything else
   if(ath.pose.bat){const w=_a.set(...ath.pose.bat).normalize();if(!ath.batDir)ath.batDir=w.clone();else ath.batDir.lerp(w,k).normalize()}
   if(early)aimBones(ath,early,ath.mv?ease(ath.mv.w):0);else{aimBones(ath);playMove(dt)}fromSnap(dt);hands(k);feet(dt);if(ath.body)plant(dt);if(ath.look||ath._gz)ath.gaze(dt);if(ath.body&&obj.visible){obj.updateMatrixWorld(true);human(ath);selfContact(ath);if(ath._hit!==false)human(ath);remember(ath,dt)}if(ath.gear.length)syncGear(ath);if(ath.dyn&&obj.visible){if(ath._gw<.01)obj.updateMatrixWorld(true);M.swing(ath,dt)}}};

 // the recorded move, laid over whatever else he is doing
 const fromSnap=dt=>{const F=ath._from;if(!F)return;F.x=Math.min(1,F.x+dt/Math.max(.001,F.fade));const u=1-ease(F.x);if(u<=0){ath._from=null;return}model.updateMatrixWorld(true);const H=bones.Hips;
  // (his hips: which way he faces turns about the upright, and only how he is tilted is blended. Blended in one piece, a man who turned round at the same
  // time was tipped over sideways on the way)
  const hq=H.getWorldQuaternion(new THREE.Quaternion()),inv=_m2.copy(T0.Hips).invert(),A_=F.r.clone().multiply(inv),B_=hq.multiply(inv),yw=q=>{_v2.set(0,0,1).applyQuaternion(q);if(_v2.x*_v2.x+_v2.z*_v2.z<.12){_v2.set(0,1,0).applyQuaternion(q);_v2.multiplyScalar(_v3.set(0,0,1).applyQuaternion(q).y>0?-1:1)}return Math.atan2(_v2.x,_v2.z)},ya=yw(A_),yb=yw(B_);let dy=ya-yb;dy=Math.atan2(Math.sin(dy),Math.cos(dy));
  A_.premultiply(_m3.setFromAxisAngle(_up,-ya));B_.premultiply(_m3.setFromAxisAngle(_up,-yb)).slerp(A_,u).premultiply(_m3.setFromAxisAngle(_up,yb+dy*u)).multiply(T0.Hips);frame.getWorldQuaternion(_m1).invert().multiply(B_);
  const ul=F.up?1-ease(Math.min(1,F.x*2.4)):u;/* (getting up, his legs come under him before his hips rise: the other way round a straight leg pushes him into the air) */
   moves.bones.forEach((n,b)=>{if(F.q[b]){if(n==='Hips')H.quaternion.copy(_m1);else bones[n].quaternion.slerp(F.q[b],F.up&&/Leg|Foot|Toe/.test(n)?ul:u)}});H.position.lerp(frame.worldToLocal(_v1.copy(F.h)),u);model.updateMatrixWorld(true)};
 // where the floor of a recording is for this man: the man who was filmed had other legs, so the lowest his own soles would come is worked out from the
 // turns of the hips, thighs, shins and feet in every frame, and that is laid on the ground
 // and the frames in which each foot bears his weight are found (the bottom of every swing), with how far it is off the floor there
 const floorOf=m=>{const M_=m.flo||(m.flo=new Map());if(M_.has(kit.build))return M_.get(kit.build);const nb=moves.bones.length,ix=n=>moves.bones.indexOf(n),Y=[[],[]],q=new THREE.Quaternion(),v=new THREE.Vector3(),p=new THREE.Vector3(),n=m.n;for(let i=0;i<n;i++)['Left','Right'].forEach((s,k)=>{p.set(0,m.h[i*3+1]*legK,0);for(const [a,b] of [['Hips',s+'UpLeg'],[s+'UpLeg',s+'Leg'],[s+'Leg',s+'Foot']])p.add(v.subVectors(P0[b],P0[a]).applyQuaternion(q.fromArray(m.q,(i*nb+ix(a))*4)));q.fromArray(m.q,(i*nb+ix(s+'Foot'))*4);let lo=9;for(const o of SOLE)lo=Math.min(lo,p.y+v.set(...o).applyQuaternion(q).y);Y[k].push(lo)});
  const L=Y[0].map((y,i)=>Math.min(y,Y[1][i])).sort((a,b)=>a-b),f=clamp(L[Math.floor(L.length*.06)],-.03,.10),at=(k,i)=>Y[k][m.loop?((i%(n-1))+(n-1))%(n-1):clamp(i,0,n-1)]-f,r=Math.max(2,Math.round(m.fps*.13)),dn=[0,1].map(k=>{const D=new Float32Array(n).fill(9);for(let i=0;i<n;i++){const y=at(k,i);let lo=y;for(let e=-r;e<=r;e++)lo=Math.min(lo,at(k,i+e));if(lo<.075&&y<lo+.022)D[i]=y}return D});
  const o={f,dn};M_.set(kit.build,o);return o};
 const playMove=dt=>{const V=ath.mv;if(!V)return;const m=V.m,nb=moves.bones.length;ath._fi=-1;V.t+=dt*V.rate;const end=Math.min((m.n-1)/m.fps,V.end);if(V.loop){V.t%=end;if(V.t<0)V.t+=end}else if(V.t>=end&&!V.hold)V.out=true;
  V.w=clamp(V.w+(V.out?-1:1)*dt/Math.max(.001,V.fade),0,1);if(V.out&&V.w<=0){ath.mv=null;return}const w=ease(V.w),x=clamp(V.t,0,end)*m.fps,i=Math.min(m.n-1,Math.floor(x)),j=Math.min(m.n-1,i+1),f=x-i;ath._fi=f<.5?i:j;const W={};
  for(let b=0;b<nb;b++){const n=moves.bones[b],B=bones[n];if(!B)continue;_m1.fromArray(m.q,(i*nb+b)*4);_m2.fromArray(m.q,(j*nb+b)*4);_m1.slerp(_m2,f).normalize();const q=(W[n]=new THREE.Quaternion()).copy(_m1).multiply(T0[n]);
   const pn=B.parent.name.replace(/^mixamorig:?/,'');_m3.copy(W[pn]||T0[pn]||frame._q0||(frame._q0=frame.getWorldQuaternion(new THREE.Quaternion()).premultiply(model.getWorldQuaternion(new THREE.Quaternion()).invert()))).invert().multiply(q);if(!V.skip||!V.skip.has(n))B.quaternion.slerp(_m3,w)}
  {const lf=V.name.endsWith('_m'),K=FLICK[lf?V.name.slice(0,-2):V.name];if(K)styled(K,V.t-m.key/m.fps,lf,w)}
  if(ath.styles){const lf=V.name.endsWith('_m'),L=ath.styles[lf?V.name.slice(0,-2):V.name];if(L)styled(L,V.t-m.key/m.fps,lf,w)}
  const h=k=>lerp(m.h[i*3+k],m.h[j*3+k],f);_v1.set(h(0)*V.root*legK,h(1)*legK-(ath._fl=floorOf(m)).f,h(2)*V.root*legK);ath.mvPos=_v1.clone();model.updateMatrixWorld(true);model.localToWorld(_v1);frame.worldToLocal(_v1);bones.Hips.position.lerp(_v1,w);
  if(!V.keepDrop)model.position.y=lerp(model.position.y,ath.lift,w);model.updateMatrixWorld(true)};
 // one man's own way of doing a recorded move: [bone, the axis it is turned about (his own frame), how far at a moment (seconds from the
 // key one)], turned the other way round for a left-hander
 const swp=n=>n.startsWith('Left')?'Right'+n.slice(4):n.startsWith('Right')?'Left'+n.slice(5):n;
 const styled=(L,t,lf,w)=>{model.updateMatrixWorld(true);obj.getWorldQuaternion(_ow);for(const [n,ax,f] of L){const a=f(t)*w;if(Math.abs(a)<.004)continue;const B=bones[lf?swp(n):n];if(!B)continue;B.getWorldQuaternion(_m1);_v2.set(ax[0],lf?-ax[1]:ax[1],lf?-ax[2]:ax[2]).applyQuaternion(_ow);_m2.setFromAxisAngle(_v2,a);_m1.premultiply(_m2);B.parent.getWorldQuaternion(_m3);B.quaternion.copy(_m3.invert().multiply(_m1));B.updateMatrixWorld(true)}};
 // the hands close round what they hold, and turn at the wrist (pose.upR / upL: where the back of the hand looks)
 const hands=k=>{for(const s of ['L','R'])ath._grip[s]+=((ath.pose['g'+s]??ath.grip[s])-ath._grip[s])*k;if(!ath.small)for(const F of FING){_m1.setFromAxisAngle(F.ax,F.a*ath._grip[F.sd]);F.b.quaternion.copy(F.base).multiply(_m1)}
  for(const s of ['L','R']){const U=ath.pose['up'+s],key='_up'+s;const tw=U?ath.tw:0;ath[key+'w']=(ath[key+'w']||0)+(tw-(ath[key+'w']||0))*k;if(U){const t=_v1.set(...U).normalize();if(!ath[key])ath[key]=t.clone();else ath[key].lerp(t,k).normalize()}if(!ath[key]||ath[key+'w']<.01)continue;
   const sd=s==='L'?'Left':'Right',H=bones[sd+'Hand'],F=bones[sd+'ForeArm'];ath.obj.getWorldQuaternion(_ow);
   // half of the turn comes from the forearm, the way a real wrist does it
   for(const [B,part] of [[F,.55],[H,1]]){B.updateMatrixWorld(true);const n=sd+(B===F?'ForeArm':'Hand');B.getWorldQuaternion(_pq);const ax=_v2.set(s==='L'?1:-1,0,0).applyQuaternion(_m2.copy(T0[n]).invert()).applyQuaternion(_pq).normalize();const up=_v3.set(0,1,0).applyQuaternion(_m2).applyQuaternion(_pq);
    const want=_v1.copy(ath[key]).applyQuaternion(_ow);want.addScaledVector(ax,-want.dot(ax));if(want.lengthSq()<.01)continue;want.normalize();const a=Math.atan2(_a.crossVectors(up,want).dot(ax),up.dot(want))*part*ath[key+'w'];
    _q.setFromAxisAngle(ax,a);_pq.premultiply(_q);B.parent.getWorldQuaternion(_q2);B.quaternion.copy(_q2.invert().multiply(_pq));B.updateMatrixWorld(true)}}};
 // the feet: whichever is lowest stands flat on the ground, the other hangs as it will, and his whole body is set so that nothing sinks or floats
 const _an=PL?PL.ankle*1.80/PL.high:.086,SOLE=[[0,-_an,-.075],[0,-_an,.10],[0,.006-_an,.185]];ath.gy=0;
 ath.open=(s,w)=>{if(!ath.small)for(const F of FING)if(F.sd===s){F.b.quaternion.slerp(F.base,w);F.b.updateMatrixWorld(true)}};      // the fingers straighten (a hand laid on somebody)
 const feet=dt=>{const mv=ath.mv?ath.mv.w:0,w=ath.ground===false||ath.pose.ground===false?0:Math.max(ath.tw,mv);ath._gw=(ath._gw||0)+(w-(ath._gw||0))*Math.min(1,dt*14);if(ath._gw<.01&&Math.abs(ath.obj.quaternion.x)+Math.abs(ath.obj.quaternion.z)>.05)return;ath.obj.updateMatrixWorld(true);ath.obj.getWorldQuaternion(_ow);
  const an=['Left','Right'].map(s=>ath.obj.worldToLocal(bones[s+'Foot'].getWorldPosition(new THREE.Vector3())).y),lo=Math.min(...an);let mn=9;
  ['Left','Right'].forEach((s,i)=>{const F=bones[s+'Foot'],flat=(1-clamp((an[i]-lo-.03)/.09,0,1))*ath._gw*(mv>.5?.6:1);F.getWorldQuaternion(_pq);
   if(flat>.01&&!ath.pose[s+'Foot']){_m1.copy(T0[s+'Foot']).invert().premultiply(_pq).premultiply(_m2.copy(_ow).invert());const d=_v1.set(0,0,1).applyQuaternion(_m1),yaw=Math.atan2(d.x,d.z);_m2.setFromAxisAngle(_up,yaw).multiply(T0[s+'Foot']).premultiply(_ow);
    // toes down no lower than flat, heels up only a little: the turn is eased in
    _pq.slerp(_m2,flat);F.parent.getWorldQuaternion(_q2);F.quaternion.copy(_q2.invert().multiply(_pq));F.updateMatrixWorld(true)}
   F.getWorldPosition(_v2);for(const o of SOLE){_v1.set(...o).applyQuaternion(_m2.copy(T0[s+'Foot']).invert()).applyQuaternion(_pq).add(_v2);mn=Math.min(mn,ath.obj.worldToLocal(_v1).y)}
   if(!mv)mn=Math.min(mn,ath.obj.worldToLocal(bones[s+'Leg'].getWorldPosition(_v1)).y-(ath.kneeR||.058))});
  // in a jump (a recorded one leaves the ground by itself) he is only ever lifted out of the floor, never pulled down to it
  // and a foot or a knee under the ground comes out of it at once, whatever he is doing
  let need=ath.lift-mn;const G=ath._from;if(G&&G.up&&need>0)need*=ease(G.x)**2;ath.gy=need>0?need:mv>.5?0:need*ath._gw;model.position.y+=ath.gy;ath.obj.updateMatrixWorld(true);
   // on his way up from the ground a foot that would be under it bends the knee, it does not push him into the air
   if(G&&G.up)for(const s of ['Left','Right']){const F=bones[s+'Foot'];F.getWorldQuaternion(_m3);F.getWorldPosition(_to);let y=9;for(const o of SOLE)y=Math.min(y,_v1.set(...o).applyQuaternion(_m2.copy(T0[s+'Foot']).invert()).applyQuaternion(_m3).y+_to.y);y-=ath.obj.position.y+ath.lift;if(y>-.004)continue;_to.y-=y;bones[s+'Leg'].getWorldPosition(_fw);const A=bones[s+'UpLeg'].getWorldPosition(new THREE.Vector3());_fw.sub(A.add(_to).multiplyScalar(.5));if(_fw.lengthSq()<.002)_fw.set(0,0,1).applyQuaternion(_ow);readNow(ath);legTo(ath,s,_to,_fw.normalize())}};
 // a foot that is on the ground stays where it is until it is lifted. In a stride the leg is reached or drawn in for as long as the foot bears his
 // weight; a man who stands and turns or drifts takes a step, one foot at a time, instead of gliding
 const FT={Left:{on:false,p:new THREE.Vector3(),e:new THREE.Vector3(),st:-1},Right:{on:false,p:new THREE.Vector3(),e:new THREE.Vector3(),st:-1}},_w=new THREE.Vector3(),_to=new THREE.Vector3(),_fw=new THREE.Vector3();ath.feet=FT;
 const plant=dt=>{const off=ath.plant===false||ath.small&&HALF||kit.lift||!obj.visible||ath._n<3||ath.fall||ath.down||ath.ground===false||ath.pose.ground===false&&!(ath.mv&&ath.mv.w>.8)||Math.abs(obj.quaternion.x)+Math.abs(obj.quaternion.z)>.05;const far=ath._pp&&ath._pp.distanceToSquared(obj.position)>.36;(ath._pp||(ath._pp=new THREE.Vector3())).copy(obj.position);if(off||far){for(const s in FT){FT[s].on=false;FT[s].e.set(0,0,0);FT[s].st=-1}return}
  const K=obj.scale.y,sp=ath._mo?ath._mo.v.length():0,run=ath.mv&&ath.mv.w>.5||sp>1.4;let need=false;obj.getWorldQuaternion(_ow);
  for(const s of ['Left','Right']){const F=FT[s],o_=FT[s==='Left'?'Right':'Left'],B=bones[s+'Foot'];B.getWorldQuaternion(_pq);B.getWorldPosition(_w);let y=9;for(const o of SOLE){_v1.set(...o).multiplyScalar(K).applyQuaternion(_m2.copy(T0[s+'Foot']).invert()).applyQuaternion(_pq);y=Math.min(y,_v1.y+_w.y)}y-=obj.position.y+ath.lift*K;const rec=ath.mv&&ath.mv.w>.6&&ath._fi>=0&&ath._fl?ath._fl.dn[s==='Left'?0:1][ath._fi]:null,c=rec!=null?rec<5:y<(run?.030:.022);let up=0,dn=c&&rec!=null?-clamp(y,-.02,.085*K):0;
   if(F.st>=0){F.st+=dt/.24;if(F.st>=1){F.st=-1;F.e.set(0,0,0)}else{F.e.multiplyScalar(Math.max(0,1-dt/.24/(1-F.st+dt/.24)));up=Math.sin(F.st*Math.PI)*.055*K}F.on=false}
   else if(!c)F.on=false;
   else if(!F.on){F.on=true;F.p.copy(_w).add(F.e)}
   if(F.on){F.e.subVectors(F.p,_w);F.e.y=0;const l=F.e.length();if(l>(run?.24:.13)*K){if(run&&!(ath.mv&&!ath.mv.loop&&ath.mv.root===0)||l>.4)F.on=false;/* (a move played on the spot while he is pushed across: he steps, he does not skate) */else if(o_.st<0){F.st=0;F.on=false}else if(l>.22*K)F.p.lerp(_w,.2)}}
   if(!F.on&&F.st<0)F.e.multiplyScalar(Math.exp(-dt*16));
   F.d=(F.d||0)+(dn-(F.d||0))*(1-Math.exp(-dt*(c?45:22)));up+=F.d;F.y=y+F.d;F.c=c;F.up=up;if(F.e.lengthSq()>2e-5||Math.abs(up)>.002)need=true}
  if(!need)return;obj.updateMatrixWorld(true);const J=readNow(ath).p;for(const s of ['Left','Right']){const F=FT[s];if(F.e.lengthSq()<=2e-5&&Math.abs(F.up)<=.002)continue;const B=bones[s+'Foot'];B.getWorldQuaternion(_m3);_to.setFromMatrixPosition(B.matrixWorld).add(F.e);_to.y+=F.up;
    // the knee goes on bending the way it already bends (his hips may be turned well away from the way he stands); a straight leg bends over its own toes
    {const A=J[s+'UpLeg'],E=J[s+'Leg'],W=J[s+'Foot'],T=J[s+'ToeBase'];_v1.subVectors(W,A).normalize();_fw.subVectors(E,A);_fw.addScaledVector(_v1,-_fw.dot(_v1));const b=Math.min(1,_fw.length()/.03);if(b>1e-3)_fw.normalize().multiplyScalar(b);_v2.subVectors(T,W);_v2.y=0;if(_v2.lengthSq()>1e-6)_fw.addScaledVector(_v2.normalize(),1.001-b)}
    legTo(ath,s,_to,_fw);B.parent.getWorldQuaternion(_q2);B.quaternion.copy(_q2.invert().multiply(_m3));B.updateMatrixWorld(true)}};
 ath.sole=w=>{let y=9;obj.updateMatrixWorld(true);for(const s of ['Left','Right']){const F=bones[s+'Foot'];F.getWorldQuaternion(_pq);F.getWorldPosition(_v2);for(const o of SOLE){_v1.set(...o).applyQuaternion(_m2.copy(T0[s+'Foot']).invert()).applyQuaternion(_pq).add(_v2);y=Math.min(y,w?_v1.y:obj.worldToLocal(_v1).y)}}return y-ath.lift};
 if(kit.tall)obj.scale.setScalar(kit.tall);
 if(kit.gear)kit.gear.forEach(x=>wear(ath,x));
 if(kit.man){ath.alive=FACE.alive(ath,kit.gaze);ath.wet=kit.wet;
  // he sweats as he works: a hard minute shows, a rest dries him a little
  ath.warm=dt=>{const v=ath._mo?ath._mo.v.length():0;ath.wet.value=clamp(ath.wet.value+dt*(v>3?.012*v/6:v>1?.002:-.0025),0,.95)};
  if(kit.man.cards){let M=null;const hd=ath.parts.head;if(PL&&hd){const [k,x,y,z]=PL.hair;M=new THREE.Matrix4().makeTranslation(x,y,z).multiply(new THREE.Matrix4().makeScale(k,k,k)).invert().multiply(new THREE.Matrix4().compose(P0.Head,T0.Head,new THREE.Vector3(1,1,1))).multiply((I=>{const c=1/new THREE.Vector3().setFromMatrixScale(I).x;return new THREE.Matrix4().makeScale(c,c,c).multiply(I)})(hd.skeleton.boneInverses[hd.skeleton.bones.indexOf(bones.Head)])).multiply(hd.bindMatrix)}const h=await FACE.hairMesh(kit.man.cards,kit.man.hc,M?hd.geometry:null,M);if(h){h.userData.hair=true;ath.hairM=h;const H=bones.Head,B=new THREE.Matrix4().compose(P0.Head,T0.Head,new THREE.Vector3(1,1,1)).invert(),p=new THREE.Vector3(),q=new THREE.Quaternion(),s=new THREE.Vector3();B.decompose(p,q,s);wear(ath,{bone:'Head',mesh:h,pos:[p.x,p.y,p.z],rot:new THREE.Euler().setFromQuaternion(q).toArray().slice(0,3)});if(PL){const [k,x,y,z]=PL.hair;ath.gear[ath.gear.length-1].off.multiply(new THREE.Matrix4().makeTranslation(x,y,z)).multiply(new THREE.Matrix4().makeScale(k,k,k))}ath.hair=h}}}
 obj.traverse(n=>{if(n.material)[].concat(n.material).forEach(m=>{m.userData.envMul??=4})});
 if(kit.mitt)for(const n in bones)if(/^LeftHand(Thumb|Index|Middle|Ring|Pinky)1$/.test(n))bones[n].scale.setScalar(.01);   // his fingers are inside the mitt
 if(kit.man)farBody(ath,g);
 obj.__ath=ath;      // (the tests find the men by it)
 return ath}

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
 stand:{Spine:[0,1,.03],RightArm:[-.17,-1,.02],RightForeArm:[-.07,-1,.22],LeftArm:[.17,-1,.02],LeftForeArm:[.07,-1,.22],RightUpLeg:[-.07,-1,.03],RightLeg:[-.01,-1,-.05],LeftUpLeg:[.10,-1,.07],LeftLeg:[.02,-1,-.07],gR:.3,gL:.3},
 despair:{Spine:[0,1,.10],hR:[-.09,1.78,.06],hL:[.09,1.78,.06],eR:[-1,.15,.35],eL:[1,.15,.35],RightUpLeg:[-.10,-1,.05],RightLeg:[0,-1,-.08],LeftUpLeg:[.12,-1,.05],LeftLeg:[0,-1,-.08]},
 gkSet:{Spine:[0,1,.30],hR:[-.44,.98,.40],hL:[.44,.98,.40],eR:[-1,-.5,-.4],eL:[1,-.5,-.4],upR:[-.25,.2,-1],upL:[.25,.2,-1],gR:.12,gL:.12,RightUpLeg:[-.30,-1,.52],RightLeg:[-.06,-1,-.42],LeftUpLeg:[.30,-1,.52],LeftLeg:[.06,-1,-.42]},
 threePoint:{Spine:[0,.10,1],hR:[-.10,.13,.66],hL:[.30,.56,.34],eR:[-1,.1,-.2],eL:[1,-.1,-.3],gR:.55,gL:.7,Head:[0,.72,.8],RightUpLeg:[-.24,-.70,.52],RightLeg:[-.05,-.66,-.80],LeftUpLeg:[.26,-.50,.84],LeftLeg:[.05,-.92,-.40]},
 block:{Spine:[0,1,.34],hR:[-.22,1.28,.48],hL:[.22,1.28,.48],eR:[-1,-.6,-.2],eL:[1,-.6,-.2],upR:[-.3,.4,-1],upL:[.3,.4,-1],gR:.2,gL:.2,RightUpLeg:[-.34,-1,.50],RightLeg:[-.06,-1,-.42],LeftUpLeg:[.34,-1,.50],LeftLeg:[.06,-1,-.42]},
 rush:{Spine:[0,1,.62],hR:[-.2,1.18,.62],hL:[.2,1.18,.62],eR:[-1,-.5,-.2],eL:[1,-.5,-.2],gR:.3,gL:.3,RightUpLeg:[-.16,-.8,.75],RightLeg:[0,-1,-.4],LeftUpLeg:[.18,-1,-.3],LeftLeg:[.02,-.8,-.7]},
 leap:{Spine:[0,1,-.02],hR:[-.16,2.22,.16],hL:[.16,2.22,.16],eR:[-1,.1,.2],eL:[1,.1,.2],upR:[0,.1,-1],upL:[0,.1,-1],gR:0,gL:0,RightUpLeg:[-.10,-1,.10],RightLeg:[0,-1,-.45],LeftUpLeg:[.10,-1,.02],LeftLeg:[0,-1,-.35]},
 goalie:{Spine:[0,1,.58],Head:[0,1,.10],hL:[.56,.80,.40],hR:[-.50,.70,.40],eL:[1,-.5,-.4],eR:[-1,-.5,-.4],upL:[.1,.25,-1],upR:[-.1,.15,1],gL:.2,gR:.8,RightUpLeg:[-.34,-1,.74],RightLeg:[-.10,-1,-.62],LeftUpLeg:[.34,-1,.74],LeftLeg:[.10,-1,-.62],LeftLegF:[.1,0,1],RightLegF:[-.1,0,1]},
 splits:{Spine:[0,1,.30],Head:[0,1,.12],hL:[.58,.62,.36],hR:[-.52,.50,.38],eL:[1,-.4,-.4],eR:[-1,-.4,-.4],upL:[.1,.25,-1],upR:[-.1,.15,1],gL:.2,gR:.8,RightUpLeg:[-.42,-.80,.42],RightLeg:[-1,-.16,-.12],LeftUpLeg:[.42,-.80,.42],LeftLeg:[1,-.16,-.12],LeftLegF:[0,.05,1],RightLegF:[0,.05,1],LeftFoot:[.6,-.1,.8],RightFoot:[-.6,-.1,.8]},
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
// a right-footed kick, recorded from a real one: he waits a few steps behind and to the left of the ball, runs up, plants, strikes at
// t = 0 and lands. ready(ball, yaw) puts him there (yaw: the way he will kick), go() starts him, at(t) sets the moment
export function kicking(ath,name='kick'){const A=new THREE.Vector3(),C={},Z=new THREE.Vector3();let on=false,st=false,N=name,R=1.2,Y=0,B=new THREE.Vector3();
 // what each recorded kick needs: where he starts, how long he takes, and where the ball has to be for his foot to meet it
 const of=n=>{if(C[n])return C[n];const m=getMove(n);if(!m)return of('kick');const o=ath.obj,p=o.position.clone(),r=o.rotation.y,lead=Math.min(1.1,m.key/m.fps);o.position.copy(Z);o.rotation.set(0,0,0);const t=ath.at(n,0,'RightToeBase'),h=ath.at(n,-lead,'Hips');o.position.copy(p);o.rotation.set(0,r,0);return C[n]={lead,hit:new THREE.Vector3(t.x,0,t.z+.06),go:new THREE.Vector3(h.x,0,h.z)}};
 const stand=()=>{const c=of(N);A.copy(c.hit).applyAxisAngle(_up,Y).multiplyScalar(-1).add(B);A.y=0;return c};
 return {get lead(){return of(N).lead/R},get name(){return N},
  ready(ball,yaw,n=name){N=n;Y=yaw;B.copy(ball);on=st=false;ath.mv=null;ath._from=null;const c=stand();ath.obj.rotation.set(0,yaw,0);ath.obj.position.copy(c.go).applyAxisAngle(_up,yaw).add(A);ath.rate=8;setPose(ath,'stand',1,true);ath.play('idle')},
  // n: which kick, r: how fast he goes at it (a slower run for a chip)
  go(n,r=1.2){if(n)N=n;R=r;const c=stand();ath.snap(.3);ath.obj.position.copy(A);ath.move(N,{at:-c.lead,rate:0,hold:true,snap:true});setPose(ath,{},0);on=true},
  at(t){if(!on||!ath.mv)return;const m=ath.mv.m,x=t<0?t*R:t;ath.mv.t=Math.max(0,m.key/m.fps+x);if(t>Math.min(1.05,(m.n-1-m.key)/m.fps-.05)&&!st){st=true;on=false;ath.settle(.45);ath.rate=8;setPose(ath,'stand',1,true)}},
  get done(){return st}}}
export function setPose(ath,p,w=1,snap=false){if(ath.feel&&ath._mood!==p){if(p==='celebrate')ath.feel('joy',4);else if(p==='despair')ath.feel('down',4)}ath._mood=p;const P=typeof p==='string'?POSES[p]:p,O=ath.pose;ath.pose=P?{...P}:{};
 // arms placed by the hands (hR, hL) keep last frame's answer until the solver runs again, so a pose can be set anew every frame
 if(P&&O)for(const [h,s] of [['hR','Right'],['hL','Left']])if(P[h]&&O[h])for(const b of ['Arm','ForeArm'])if(!P[s+b]&&O[s+b])ath.pose[s+b]=O[s+b];
 /* a copy: IK writes into it */ath.tw=P&&Object.keys(P).length?clamp(w,0,1):0;ath.w=ath.tw;ath.tdrop=(P&&P.drop||0)*clamp(w,0,1);
 if(snap){ath.drop=ath.tdrop;for(const n of CHAIN){const t=ath.pose[n];if(t)ath.cur[n]={d:new THREE.Vector3(...t).normalize(),w:ath.tw};else delete ath.cur[n]}}}

// ------------------------------------------------------------------ gear: uniforms with numbers, helmets, faces, worn on the skeleton
// Each piece rides a bone: every frame it takes the bone's world position and turn (not its scale) plus its own offset.
const _gm=new THREE.Matrix4(),_gp=new THREE.Vector3(),_gq=new THREE.Quaternion(),_gs=new THREE.Vector3(),_go=new THREE.Matrix4(),_one=new THREE.Vector3(1,1,1);
function syncGear(ath){ath.obj.updateMatrixWorld(true);_go.copy(ath.obj.matrixWorld).invert();
 for(const g of ath.gear){const b=ath.bones[g.bone];if(!b)continue;b.matrixWorld.decompose(_gp,_gq,_gs);_gm.compose(_gp,_gq,g.bone==='Head'?_gs.setScalar(ath.headK||1):_one).multiply(g.off);g.mesh.matrix.copy(_go).multiply(_gm)}}
export function wear(ath,{bone,mesh,pos=[0,0,0],rot=[0,0,0]}){mesh.matrixAutoUpdate=false;mesh.traverse(n=>{if(n.isMesh){n.castShadow=!mesh.userData.hair;n.frustumCulled=false}if(n!==mesh)n.matrixAutoUpdate=true});
 const off=new THREE.Matrix4().compose(new THREE.Vector3(...pos),new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),_one);ath.obj.add(mesh);ath.gear.push({bone,mesh,off});return mesh}
// the back of the shirt (name and number) on the left half of one picture, the chest number on the right half
const lum=c=>{const x=new THREE.Color(c);return x.r*.3+x.g*.6+x.b*.1};
// block numbers, drawn as bent bars with cut corners, the way they are sewn on
const K_=.14,BLOCK={0:[[K_,0,1-K_,0,1,K_,1,1-K_,1-K_,1,K_,1,0,1-K_,0,K_,K_,0,1-K_,0]],1:[[.16,.14,.55,0,.55,1],[.14,1,.96,1]],2:[[0,.27,0,K_,K_,0,1-K_,0,1,K_,1,.36,0,.84,0,1,1,1]],3:[[0,.22,0,K_,K_,0,1-K_,0,1,K_,1,.40,.88,.49,.34,.49],[.88,.49,1,.58,1,1-K_,1-K_,1,K_,1,0,1-K_,0,.78]],4:[[.74,1,.74,0,.60,0,0,.60,0,.73,1,.73]],5:[[.98,0,0,0,0,.42,1-K_,.42,1,.42+K_,1,1-K_,1-K_,1,K_,1,0,1-K_,0,.79]],6:[[1,.22,1,K_,1-K_,0,K_,0,0,K_,0,1-K_,K_,1,1-K_,1,1,1-K_,1,.43+K_,1-K_,.43,0,.43]],7:[[0,.20,0,0,1,0,1,.14,.42,1]],8:[[K_,0,1-K_,0,1,K_,1,.38,.88,.49,1,.60,1,1-K_,1-K_,1,K_,1,0,1-K_,0,.60,.12,.49,0,.38,0,K_,K_,0,1-K_,0],[.12,.49,.88,.49]],9:[[0,.78,0,1-K_,K_,1,1-K_,1,1,1-K_,1,K_,1-K_,0,K_,0,0,K_,0,.57-K_,K_,.57,1,.57]]};
function block(c,t,x,y,px,lw,fill,edge){const H=px*.60,W=H*.50,s=H*.215,gap=s*1.62,n=t.length,tot=n*W+(n-1)*gap;c.save();c.lineJoin='bevel';c.lineCap='butt';c.miterLimit=2;for(const [col,w,cap] of [[edge,s+lw*1.5,lw*.75],[fill,s,0]]){c.strokeStyle=col;c.lineWidth=w;for(let i=0;i<n;i++)for(const L of BLOCK[t[i]]||[]){const X=x-tot/2+i*(W+gap),Y=y-H/2,P=[];for(let k=0;k<L.length;k+=2)P.push([X+L[k]*W,Y+L[k+1]*H]);if(cap){const e=(a,b)=>{const d=Math.hypot(a[0]-b[0],a[1]-b[1])||1;return [a[0]+(a[0]-b[0])/d*cap,a[1]+(a[1]-b[1])/d*cap]};P[0]=e(P[0],P[1]);P[P.length-1]=e(P[P.length-1],P[P.length-2])}c.beginPath();P.forEach((p,k)=>k?c.lineTo(...p):c.moveTo(...p));c.stroke()}}c.restore()}
function numTex(num,name,fill,edge,front){return canvasTex(1024,512,(c,w,h)=>{c.clearRect(0,0,w,h);c.textAlign='center';c.textBaseline='middle';const lk=front&&front.lw||1;c.lineJoin=lk<1?'miter':'round';c.miterLimit=3;const F='"Barlow Condensed",Impact,sans-serif';
 const put=(t,x,y,px,lw,sx=1)=>{if(/^\d+$/.test(t)){block(c,t,x,y,px*1.12,lw*lk*(edge===fill?.25:1),fill,edge);return}c.save();c.translate(x,y);c.scale(sx,1);c.font=`800 ${px}px ${F}`;c.lineWidth=lw*lk;c.strokeStyle=edge;c.fillStyle=fill;if('letterSpacing' in c)c.letterSpacing=(px*.035+lw*.5)+'px';if(edge!==fill)c.strokeText(t,0,0);/* (the same colour round it would only fill the letters in) */c.fillText(t,0,0);c.restore()};
 if(name)put(name,256,64,86,6,1.12);put(num,256,name?(front&&front.bpx?250:300):270,front&&front.bpx||330,16,1.06);if(front&&front.px!==0)put(num,768,front.y||150,front.px||200,11,1.06);if(front&&front.word)put(front.word,768,front.wy,front.wpx,8,1.1)})}
// what each sport wears: main colour, trim, and the parts of the body that show
export const TONES=[{t:'#5b3a28',f:[1,0,0],h:'#0d0a08',e:'#24140b'},{t:'#7b5038',f:[.8,0,.2],h:'#0f0b09',e:'#2a180d'},{t:'#9a6a4a',f:[.5,.1,.4],h:'#120d0a',e:'#331e10'},{t:'#b98660',f:[.15,.35,.5],h:'#17100b',e:'#3a2413'},{t:'#cf9f7c',f:[0,.1,.9],h:'#24170e',e:'#4a3420'},{t:'#dcb092',f:[0,0,1],h:'#3a2616',e:'#3f5a63'},{t:'#d3a47e',f:[0,.9,.1],h:'#0f0c0b',e:'#2b190e'}];
export function kit(sport,col,trim,num='',name='',b={}){const live={},Y=b.me||{};const dyn=M.dress(b);const who=TONES[b.tone??Math.floor(Math.random()*TONES.length)],W='#eef0f2',K='#14161a',st=M.STYLE[sport]||0,P=M.PART,dark=lum(col)<.45,edge=lum(trim)>.4&&dark?trim:(dark?W:K),fill=dark?W:K;
 // somebody you made (b.me), or a man of a club (b.seed), looks the same every time; anybody else is new each game
 const j=Y.face!=null?dice(Y.face*7919+31):b.seed!=null?dice(b.seed):Math.random;
 // which of the fourteen men he is, with a little of another one, so that even two of the same are not twins
 const tn=TONES.indexOf(who),fit=FACE.MEN.filter(m=>m.tone.includes(tn)),man=Y.face!=null?FACE.MEN[Y.face%14]:fit[Math.floor(j()*fit.length)%fit.length],kin=Y.face!=null?man:fit[Math.floor(j()*fit.length)%fit.length],mixd=Y.face!=null?0:j()*.38,bare=/basketball|soccer|keeper|boxing/.test(sport),beard=Y.beard??man.beard[0]+j()*(man.beard[1]-man.beard[0]),hc=Y.hc||who.h;
 let cut=Y.hair!=null?['bald','buzz','fade','short01','afro','locs','crop','hair02','rows','curls'][Y.hair]:man.hair[Math.floor(j()*man.hair.length)%man.hair.length];if(!bare&&cut!=='bald')cut='buzz';if(sport==='boxing'&&(cut==='afro'||cut==='locs'))cut='rows';
 const wet={value:sport==='boxing'?.12:.05},hurt={value:new THREE.Vector4()},gaze={value:new THREE.Vector2()};
 const third={basketball:W,soccer:trim,keeper:W,football:W,baseball:W,pitcher:W,hockey:lum(trim)>.4?K:W,goalie:lum(trim)>.4?K:W}[sport]||W;
 const NP={basketball:{back:1.10,front:1.10,f:{y:272,px:160,word:name||'',wy:138,wpx:96,lw:.6,bpx:255}},soccer:{back:1.12,front:1.13,f:{y:260,px:120}},keeper:{back:1.12,front:1.13,f:{y:260,px:120}},football:{back:1.115,front:1.10,f:{y:250,px:300}},baseball:{back:1.13,front:1.12,f:{y:0}},pitcher:{back:1.13,front:1.12,f:{y:0}},hockey:{back:1.08,front:1.13,f:{y:1e-6,px:0,word:'BFS',wy:256,wpx:190,lw:.8}},goalie:{back:1.08,front:1.1,f:null}}[sport]||{back:1.1,front:1.1,f:null};
 const nt=num===''?null:{tex:numTex(String(num),name,fill,edge,NP.f&&NP.f.y?NP.f:null),back:NP.back,front:NP.front};
 const cloth=(p,a,b=trim,c=third,n)=>{const q=M.clothMat(P[p],st,a,b,c,n);q.userData.main=a;return q};
 const m={skin:M.skinMat(who.t,{maps:FACE.bodyMaps(tn<3),wet,hurt,glove:sport==='baseball'||sport==='football'?Y.grip||(sport==='football'?K:dark?col:K):null,band:sport==='basketball'?(Y.band!=null?Y.band||null:j()<.6?W:null):null,bare:sport==='boxing',live}),head:FACE.headMat(who.t,man,{hair:hc,beard,cut:cut==='bald'?.12:cut==='buzz'?1:/hair02|short01|crop|curls|locs/.test(cut)?2.4/* (some skulls are wider than this hair: short sides under it, never bare skin) */:.9,wet,hurt}),eye:FACE.eyeMat(who.e,{gaze}),lash:FACE.lashMat(),teeth:FACE.teethMat(),shirt:cloth('shirt',col,trim,third,nt)};
 if(sport==='basketball')Object.assign(m,{pants:cloth('pants',col),belt:cloth('belt',trim,col),sock:cloth('sock',W,col),shoe:M.shoeMat(Y.shoe||[W,K,col,'#ea6a2c',W,'#d7ef4d',K,trim][Math.abs((+num||0)*7+(b.seed||0)*3)%8],lum(col)>.8?K:col,W)});
 else if(sport==='soccer')Object.assign(m,{pants:cloth('pants',lum(trim)>.4?trim:W,col),sock:cloth('sock',col),shoe:M.shoeMat(Y.shoe||(j()<.5?'#e8eef0':'#d6f04a'),K,K)});
 else if(sport==='keeper')Object.assign(m,{pants:cloth('pants',K,col),sock:cloth('sock',col,K),sleeve:cloth('sleeve',col,K),glove:cloth('glove',W,col),shoe:M.shoeMat('#23262b',W,K)});
 else if(sport==='football')Object.assign(m,{pants:cloth('pants','#dfe2e6',col,W),sock:cloth('sock',col,W),belt:cloth('belt',K),shoe:M.cleatMat(Y.shoe||K,Y.shoe===K||!Y.shoe?W:col,'#d9dcdf'),helmet:M.shellMat(col,trim,W),mask:M.steelMat(Y.mask||'#aeb4bb'),strap:M.plainMat(W),padding:M.plainMat('#17191d',.9),glove:cloth('glove',Y.grip||K,Y.grip?K:'#24272d')});
 else if(sport==='baseball'||sport==='pitcher')Object.assign(m,{pants:cloth('pants','#e3e5e6',col),sock:cloth('sock',col),belt:cloth('belt',K),shoe:M.shoeMat(Y.shoe||K,Y.shoe?col:W,'#2a2c30')},sport==='baseball'?{helmet:M.shellMat(col,trim,W,3)}:{cap:cloth('cap',col,col,W,{tex:numTex('BFS','',fill,edge,null),back:0,front:0}),mitt:M.leatherMat('#7a4524','#d9b27c')});
 else if(sport==='boxing')Object.assign(m,{shirt:null,pants:cloth('pants',col,trim),sock:cloth('sock',W),belt:cloth('belt',col,trim,W,{tex:canvasTex(1024,190,(c,w,h)=>{c.clearRect(0,0,w,h);c.font='800 165px "Barlow Condensed",Impact,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle=trim;c.fillText(String(name||'BFS').toUpperCase().slice(0,12),w/2,h/2+8,w*.96)}),back:0,front:0}),shoe:M.shoeMat(Y.shoe||K,lum(col)<.08?W:col,'#2a2c30',true),skin:Object.assign(m.skin,{side:THREE.DoubleSide}),glove:M.gloveMat(b.glove||'#b3121d',live),cuff:M.cuffMat('#e9e9e6',b.glove||'#b3121d')});
 else if(sport==='hockey')Object.assign(m,{pants:cloth('pants',K,trim),sock:cloth('sock',col),glove:cloth('glove',col,W),shoe:M.shoeMat(K,'#3a3d42','#1a1b1d',true),blade:M.skateMat(),helmet:M.shellMat(col,trim,W,1),strap:M.plainMat('#22252a'),visor:M.visorMat(),padding:M.plainMat('#101216',.9)});
 else if(sport==='goalie')Object.assign(m,{pants:cloth('pants',K,trim),sock:cloth('sock',W,col),glove:cloth('glove',col,W),shoe:M.shoeMat(K,'#3a3d42','#1a1b1d',true),blade:M.skateMat(),helmet:M.shellMat(W,col,trim,2),mask:M.steelMat('#cfd4da'),pad:M.padMat('#e9ebec',col),blocker:M.padMat('#e9ebec',col),mitt:M.leatherMat('#2a2320',col)});
 else Object.assign(m,{pants:cloth('pants',K),sock:cloth('sock',W),shoe:M.shoeMat(W,col,W)});
 const plain={skin:who.t,head:who.t,sock:sport==='basketball'||sport==='boxing'?W:sport==='goalie'||sport==='football'&&0?W:col,shoe:Y.shoe||(/football|baseball|pitcher|hockey|goalie/.test(sport)?K:W),strap:W,mask:Y.mask||'#aeb4bb',blade:'#23262b',glove:sport==='boxing'?b.glove||'#b3121d':col,cuff:'#e9e9e6',belt:sport==='boxing'?col:K,sleeve:col};
 for(const p of ['pants','shirt'])if(m[p]){m[p].side=THREE.DoubleSide;m[p].shadowSide=THREE.BackSide}/* (where cloth folds between the legs its inside shows, not a hole) */
 for(const p in m)if(m[p])m[p].userData.far=m[p].userData.main||plain[p];
 M.dress(null);return {mats:m,dyn,live,wet,gaze,man:{is:[FACE.MEN.indexOf(man),FACE.MEN.indexOf(kin),mixd],cards:FACE.CUTS.includes(cut)&&(bare||cut!=='buzz')?cut:null,hc},mitt:sport==='pitcher'||sport==='goalie',lift:/hockey|goalie/.test(sport)?.047:0}}
// how each sport builds a man: muscle, weight round the middle, neck and shoulders, limbs; a little different for everybody
const SHAPE={basketball:[.55,0,.35,.05],soccer:[.42,0,.25,0],keeper:[.45,0,.3,.1],football:[.80,.10,.95,.35],hockey:[.6,.12,.6,.2],goalie:[.5,.12,.5,.2],baseball:[.62,.14,.6,.25],pitcher:[.5,.12,.5,.2],boxing:[.85,0,.55,.12]};
export function shape(sport,o={}){const s=SHAPE[sport]||[.5,0,.5,0],j=k=>(Math.random()-.5)*k;return {muscle:clamp(s[0]+j(.4),0,1.2),weight:clamp(s[1]+j(.16),0,1.2),neck:clamp(s[2]+j(.3),0,1.3),limb:clamp(s[3]+j(.2),0,1),...o}}
const MOVES={baseball:['baseball'],pitcher:['baseball'],basketball:['basketball'],football:['football'],football_far:['football'],soccer:['soccer','floor'],keeper:['soccer','floor'],hockey:['floor'],boxing:['boxing','floor']};
// a left-handed fielder wears it on his right: the same mitt, reflected, and hung on the other hand
export function swapMitt(a,left){const p=a.parts.mitt;if(!p||!p.isSkinnedMesh)return;p.userData.g??=p.geometry;if(left&&!p.userData.gm){const g=p.userData.g.clone(),bn=p.skeleton.bones.map(b=>b.name),sw=bn.map(n=>{const k=n.replace(/Left|Right/,x=>x==='Left'?'Right':'Left'),i=bn.indexOf(k);return i<0?bn.indexOf(n):i});const ps=g.attributes.position,nr=g.attributes.normal,si=g.attributes.skinIndex;for(let i=0;i<ps.count;i++){ps.setX(i,-ps.getX(i));if(nr)nr.setX(i,-nr.getX(i));for(let k=0;k<4;k++)si.setComponent(i,k,sw[si.getComponent(i,k)])}
  if(g.index){const x=g.index.array.slice();for(let i=0;i<x.length;i+=3){const t=x[i];x[i]=x[i+1];x[i+1]=t}g.setIndex(new THREE.BufferAttribute(x,1))}p.userData.gm=g}
 p.geometry=left?p.userData.gm:p.userData.g;for(const n in a.bones)if(/^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)1$/.test(n))a.bones[n].scale.setScalar(n.startsWith(left?'Right':'Left')?.01:1)}
const dice=s=>{let h=(s*2654435761)>>>0;return ()=>{h=h+0x6D2B79F5|0;let t=Math.imul(h^h>>>15,1|h);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}};
// your own man, the way you made him: in your colours, or your club's (o: c1, c2, name). rival(): what the other side wears beside them
export const mine=s=>{const m=ME.read(s),c=ME.colors(s,m);return {num:m.num,n:ME.label(s,m)||'BFS',c1:c[0],c2:c[1],m}};
export const rival=(s,red=['#b91c1c','#f8fafc'])=>['#b91c1c','#ea580c'].includes(mine(s).c1)?['#1d4ed8','#f8fafc']:red;
export const myMan=(s,o={})=>{const y=mine(s),c1=o.c1||y.c1,c2=o.c2||y.c2;return player(o.kit||s,c1,c2,s==='boxing'?'':y.num,o.name??y.n,undefined,{...ME.look(s,y.m,c1,c2),...o.body})};
// a man from a club's list (club.js): his own face, number and size
export const clubMan=(s,m,c1,c2,ab='',base={},build)=>player(s,c1,c2,m.no,ab,build,{...base,tone:m.t,seed:m.f+1,tall:(base.tall||1.03)+(m.h||0)*.025});
// everybody on the stage: core keeps them apart after each frame has been posed
// Where contact had pushed a man a moment ago is where he starts this time, easing back as room opens up, so two men who lean on each other
// stay on their own sides. Only for games that put their men down afresh every frame (S.warm); a man who has been moved somewhere else starts anew
const warmUp=(C,dt)=>{const k=Math.exp(-dt*5);for(const a of C){const p=a.obj.position;if(a.rag||a.down||!a.obj.visible){a._bs=null;continue}if(!a._bs){a._bs=p.clone();a._of=new THREE.Vector3();a._af=p.clone();continue}
 const b=p.distanceToSquared(a._bs),f=p.distanceToSquared(a._af);a._bs.copy(p);if(b>.12||f<b)continue;p.addScaledVector(a._of,k)}};
const CREW=new Set();let HALF=false,odd=0,GEN=0;
// a man who is not needed any more: out of the count, and his cloth and skin off the graphics chip
export const leave=a=>CREW.delete(a),crewSize=()=>CREW.size;
export function forget(a){CREW.delete(a);if(!a||!a.obj)return;a.obj.traverse(o=>{if(o.isMesh||o.isSkinnedMesh){o.geometry&&o.geometry.dispose();for(const m of [].concat(o.material||[]))m.dispose&&m.dispose()}})}
// the same man in another shirt: football's two sides change ends without loading anybody again
export function recolor(a,sport,col,trim,num='',name=''){a.kits??={};const k=a.kits[col+trim+num+name]??=kit(sport,col,trim,num,name,a.build_||{}).mats;for(const p of ['shirt','pants','sock','belt','helmet','glove'])if(a.parts[p]&&k[p]&&!(p==='glove'&&!/hockey|goalie|keeper/.test(sport))){if(a.own)(k[p].defines??={}).NEWB=1;a.parts[p].material=k[p]}a.tint&&a.tint()}
export function player(sport,col,trim,num='',name='',build,body){const gen=GEN;const b=shape(sport,body),k=kit(sport,col,trim,num,name,b);const pat=build||(sport==='basketball'&&b.tall>=1.10?'big':0)||BUILD[sport]||'base';return athlete({...k,moves:MOVES[sport],build:pat,tall:b.tall,ub:b,fat:b.fat,kg:b.kg||(FRAME.KG[pat.replace('_far','')]||FRAME.KG.base)(180*(b.tall||1)),pattern:pat.replace('_far','')}).then(a=>{a.build_=b;a.headK=a.own?1:a.frame_?a.frame_.G.head:.965;a.bones.Head.scale.setScalar(a.headK);/* a head hardly grows with the man: on a tall one it is small */if(sport==='basketball')a.grip={L:.40,R:.40};/* loose hands curl */bodyOf(a,sport,b);a.afterContact=()=>{if(a.gear.length)syncGear(a)};if(gen===GEN)CREW.add(a);return a})}
