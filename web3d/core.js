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
export const LEVELS=['Rookie','Pro','All-Star','MVP','Legend'],UNLOCK=70;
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
 const bloom=new UnrealBloomPass(new THREE.Vector2(256,256),opt.bloom??.4,.45,.9);composer.addPass(bloom);composer.addPass(new OutputPass());
 const ui=document.createElement('div');ui.className='a3ui';ui.innerHTML=`<div class="a3bug"><b></b><span></span></div><div class="a3call"><b></b><small></small></div><div class="a3tip"></div><button class="a3snd" type="button" aria-label="Sound">${MUTE?'🔇':'🔊'}</button>`;wrap.appendChild(ui);
 const low=/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
 const fit=()=>{const w=wrap.clientWidth||el.clientWidth||360,h=wrap.clientHeight||el.clientHeight||640;renderer.setSize(w,h,false);composer.setSize(w,h);
  camera.aspect=w/h;camera.fov=S0.hfov?Math.max(S0.fov,2*Math.atan(Math.tan(S0.hfov*Math.PI/360)/camera.aspect)*180/Math.PI):S0.fov;camera.updateProjectionMatrix()};
 const ro=new ResizeObserver(fit);ro.observe(wrap);
 const S={scene,camera,renderer,ui,t:0,alive:true,onFrame:null,onDown:null,onMove:null,onUp:null,onKey:null,
  bug(l,r){ui.querySelector('.a3bug b').textContent=l||'';ui.querySelector('.a3bug span').textContent=r||''},
  call(big,cls='',sub=''){const c=ui.querySelector('.a3call');c.className='a3call show '+cls;c.querySelector('b').textContent=big;c.querySelector('small').textContent=sub;clearTimeout(c._t);c._t=setTimeout(()=>c.classList.remove('show'),1600)},
  tip(t){const e=ui.querySelector('.a3tip');e.textContent=t||'';e.classList.toggle('show',!!t)},
  slowmo(k,d){tsc=k;slowUntil=S.t+d*k},
  shake(a){shk=Math.max(shk,a)},
  confetti(p,n=120,cols=['#ff4fd8','#22d3ee','#facc15','#ffffff']){for(let i=0;i<n&&conf.length<600;i++){const m=new THREE.Mesh(cgeo,new THREE.MeshBasicMaterial({color:cols[i%cols.length],side:THREE.DoubleSide}));m.position.copy(p);scene.add(m);
   conf.push({m,v:new THREE.Vector3(rand(-3,3),rand(2,7),rand(-3,3)),r:new THREE.Vector3(rand(-9,9),rand(-9,9),rand(-9,9)),l:rand(1.6,2.6)})}},
  stop(){if(!S.alive)return;S.alive=false;if(window.__bfs3dCur===S)window.__bfs3dCur=null;ro.disconnect();removeEventListener('keydown',key);try{renderer.dispose();composer.dispose&&composer.dispose()}catch(e){}wrap.remove()},
  intro(o){return new Promise(res=>{const C=career(o.id);if(window.__bfs3dAuto){res(o.level||1);return}
   const d=document.createElement('div');d.className='a3intro';const start=Math.min(C.top,C.last||C.top);
   d.innerHTML=`<div class="a3ibox"><small>${o.sport}</small><h3>${o.title}</h3><ul>${o.how.map(h=>`<li>${h}</li>`).join('')}</ul>
    <div class="a3lv">${LEVELS.map((n,k)=>`<button type="button" data-lv="${k+1}" ${k+1>C.top?'disabled':''} class="${k+1===start?'on':''}"><b>${n}</b><span>${C.best[k+1]!=null?'Best '+C.best[k+1]:k+1>C.top?'Locked':'New'}</span></button>`).join('')}</div>
    <p class="a3goal">${C.top<5?`Score ${UNLOCK} or more at ${LEVELS[C.top-1]} to unlock ${LEVELS[C.top]}.`:'Every level unlocked. Chase your bests.'}</p><button class="a3go" type="button">Play</button></div>`;
   ui.appendChild(d);let lv=start;
   d.querySelectorAll('[data-lv]').forEach(b=>b.onclick=e=>{e.stopPropagation();if(b.disabled)return;lv=+b.dataset.lv;d.querySelectorAll('[data-lv]').forEach(x=>x.classList.toggle('on',x===b))});
   d.querySelector('.a3go').onclick=e=>{e.stopPropagation();d.remove();ac();res(lv)}})},
  record(id,lv,score){const C=career(id);C.plays++;C.last=lv;const prev=C.best[lv];if(prev==null||score>prev)C.best[lv]=score;let msg='';
   if(prev!=null&&score>prev)msg=` New best at ${LEVELS[lv-1]}.`;else if(prev==null)msg=` First ${LEVELS[lv-1]} score on the board.`;else msg=` (${LEVELS[lv-1]})`;
   if(score>=UNLOCK&&lv===C.top&&C.top<5){C.top++;C.last=C.top;msg+=` ${LEVELS[C.top-1]} unlocked!`}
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
 const cgeo=new THREE.PlaneGeometry(.06,.1),conf=[];let tsc=1,slowUntil=0,shk=0;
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
  if(frames===2||frames===90)scene.traverse(o=>{if(o.material)[].concat(o.material).forEach(m=>{if('envMapIntensity' in m&&!m.userData.envSet){m.envMapIntensity=envI*(m.userData.envMul??1);m.userData.envSet=1}})});
  try{S.onFrame&&S.onFrame(dt,S.t)}catch(err){console.error(err)}
  for(let i=conf.length-1;i>=0;i--){const c=conf[i];c.l-=dt;c.v.y-=6*dt;c.v.multiplyScalar(1-dt*.8);c.m.position.addScaledVector(c.v,dt);c.m.rotation.x+=c.r.x*dt;c.m.rotation.y+=c.r.y*dt;if(c.l<=0||c.m.position.y<0){scene.remove(c.m);c.m.material.dispose();conf.splice(i,1)}}
  let sv=null;if(shk>.001){sv=camera.position.clone();camera.position.add(new THREE.Vector3(rand(-1,1),rand(-1,1),rand(-1,1)).multiplyScalar(shk));shk*=Math.pow(.02,dt)}
  if(Q===2)composer.render();else renderer.render(scene,camera);if(sv)camera.position.copy(sv);
  requestAnimationFrame(loop)};
 fit();requestAnimationFrame(loop);return S}

// ------------------------------------------------------------------ athletes
let GLB=null;const loadGLB=()=>GLB||(GLB=new GLTFLoader().loadAsync(new URL('../assets3d/athlete.glb',import.meta.url).href));
// which bone each bone points at (a segment's direction runs from the bone to this child)
const CHILD={Hips:'Spine',Spine:'Spine1',Spine1:'Spine2',Spine2:'Neck',Neck:'Head',Head:'HeadTop_End',
 LeftShoulder:'LeftArm',LeftArm:'LeftForeArm',LeftForeArm:'LeftHand',LeftHand:'LeftHandMiddle1',RightShoulder:'RightArm',RightArm:'RightForeArm',RightForeArm:'RightHand',RightHand:'RightHandMiddle1',
 LeftUpLeg:'LeftLeg',LeftLeg:'LeftFoot',LeftFoot:'LeftToeBase',RightUpLeg:'RightLeg',RightLeg:'RightFoot',RightFoot:'RightToeBase'};
const CHAIN=['Spine','Spine1','Spine2','Neck','Head','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'];
const _a=new THREE.Vector3(),_b=new THREE.Vector3(),_q=new THREE.Quaternion(),_q2=new THREE.Quaternion(),_pq=new THREE.Quaternion(),_id=new THREE.Quaternion(),_ow=new THREE.Quaternion();
function aimBones(ath){const pose=ath.pose||{},w=clamp(ath.w,0,1);if(w<=0)return;ath.obj.updateMatrixWorld(true);ath.obj.getWorldQuaternion(_ow);
 for(const n of CHAIN){const d=pose[n];if(!d)continue;const b=ath.bones[n],c=ath.bones[CHILD[n]];if(!b||!c)continue;
  b.getWorldPosition(_a);c.getWorldPosition(_b);const cur=_b.sub(_a).normalize();const want=_a.set(d[0],d[1],d[2]).normalize().applyQuaternion(_ow);
  _q.setFromUnitVectors(cur,want);_q2.copy(_id).slerp(_q,w);
  b.getWorldQuaternion(_pq);_pq.premultiply(_q2);const par=b.parent;par.getWorldQuaternion(_q);b.quaternion.copy(_q.invert().multiply(_pq));b.updateMatrixWorld(true)}}
export async function athlete(kit={}){
 const g=await loadGLB();const model=SkeletonUtils.clone(g.scene);const obj=new THREE.Group();obj.add(model);
 model.traverse(n=>{if(!n.isMesh)return;n.castShadow=true;n.receiveShadow=true;n.frustumCulled=false;const isJ=/joint/i.test(n.name)||/joint/i.test(n.material&&n.material.name||'');
  if(kit.skin){// a person: matte skin with a soft sheen; the joint rings the same skin a shade deeper so the body reads as one
   const col=new THREE.Color(kit.skin);if(isJ)col.multiplyScalar(.9);n.material=new THREE.MeshPhysicalMaterial({color:col,roughness:.6,metalness:0,sheen:.55,sheenRoughness:.55,sheenColor:new THREE.Color('#ffc2a8'),clearcoat:.06,clearcoatRoughness:.6})}
  else n.material=new THREE.MeshPhysicalMaterial({color:new THREE.Color(isJ?(kit.joints||'#1f2937'):(kit.body||'#1d4ed8')),roughness:isJ?.45:.32,metalness:isJ?.35:.05,clearcoat:isJ?.2:.6,clearcoatRoughness:.25})});
 const bones={};model.traverse(n=>{if(n.isBone)bones[n.name.replace(/^mixamorig:?/,'')]=n});
 const mixer=new THREE.AnimationMixer(model);const acts={};for(const c of g.animations)acts[c.name]=mixer.clipAction(c);let cur=null;
 const ath={obj,model,bones,mixer,pose:null,w:0,drop:0,gear:[],
  play(name,fade=.2){const a=acts[name];if(!a||cur===a)return;a.reset().setEffectiveWeight(1).fadeIn(fade).play();if(cur)cur.fadeOut(fade);cur=a},
  stopAnim(){if(cur){cur.fadeOut(.1);cur=null}},
  update(dt){mixer.update(dt);model.position.y=-ath.drop;if(ath.w>0)aimBones(ath);if(ath.gear.length)syncGear(ath)}};
 if(kit.gear)kit.gear.forEach(x=>wear(ath,x));return ath}

// poses: where each body segment points, in the athlete's own frame (x = his left, y = up, z = the way he faces). drop lowers the
// whole body (for kneeling and crouching), in metres.
export const POSES={
 shootSet:{RightArm:[-.3,.6,.5],RightForeArm:[0,1,.2],LeftArm:[.3,.5,.6],LeftForeArm:[-.3,.8,.4],RightUpLeg:[-.05,-1,.35],RightLeg:[0,-1,-.25],LeftUpLeg:[.05,-1,.35],LeftLeg:[0,-1,-.25],drop:.06},
 shootRelease:{RightArm:[-.15,.9,.45],RightForeArm:[0,.9,.5],RightHand:[0,.3,1],LeftArm:[.3,.7,.5],LeftForeArm:[-.2,.9,.2],RightUpLeg:[-.05,-1,.05],RightLeg:[0,-1,0],LeftUpLeg:[.05,-1,.05],LeftLeg:[0,-1,0]},
 kickBack:{Spine:[0,1,-.1],RightUpLeg:[-.1,-.8,-.6],RightLeg:[0,-.5,-.9],LeftUpLeg:[.1,-1,.15],LeftLeg:[0,-1,-.1],LeftArm:[1,-.2,.3],RightArm:[-.8,-.4,-.4]},
 kickThrough:{Spine:[0,1,-.25],RightUpLeg:[-.05,-.3,.95],RightLeg:[0,.1,1],LeftUpLeg:[.1,-1,-.1],LeftLeg:[0,-1,-.15],LeftArm:[1,.1,-.3],RightArm:[-.7,-.3,.6]},
 keeperReady:{Spine:[0,1,.35],RightArm:[-.7,-.4,.6],RightForeArm:[-.2,.2,1],LeftArm:[.7,-.4,.6],LeftForeArm:[.2,.2,1],RightUpLeg:[-.3,-1,.6],RightLeg:[0,-1,-.4],LeftUpLeg:[.3,-1,.6],LeftLeg:[0,-1,-.4],drop:.12},
 dive:{RightArm:[-.3,1,.2],RightForeArm:[-.2,1,.1],LeftArm:[.3,1,.2],LeftForeArm:[.2,1,.1],RightUpLeg:[-.1,-1,0],RightLeg:[0,-1,0],LeftUpLeg:[.1,-1,0],LeftLeg:[0,-1,0]},
 celebrate:{RightArm:[-.5,.85,0],RightForeArm:[-.4,.9,0],LeftArm:[.5,.85,0],LeftForeArm:[.4,.9,0]},
 kneel:{Spine:[0,1,.25],RightUpLeg:[-.12,0,1],RightLeg:[0,-1,0],LeftUpLeg:[.12,-.9,-.1],LeftLeg:[0,-.1,-1],RightArm:[-.3,-.6,.7],RightForeArm:[.2,-.5,.8],LeftArm:[.3,-.6,.7],LeftForeArm:[-.2,-.5,.8],drop:.46},
 batStance:{Spine:[0,1,.12],RightArm:[-.5,-.5,.6],RightForeArm:[.3,.8,.3],LeftArm:[-.4,-.3,.85],LeftForeArm:[-.6,.6,.3],RightUpLeg:[-.35,-1,.1],RightLeg:[0,-1,-.15],LeftUpLeg:[.35,-1,.1],LeftLeg:[0,-1,-.15],drop:.08},
 batSwing:{Spine:[.25,1,.1],RightArm:[.2,-.5,.85],RightForeArm:[.5,-.1,.85],LeftArm:[.6,-.4,.6],LeftForeArm:[.8,0,.4],RightUpLeg:[-.35,-1,.05],RightLeg:[0,-1,-.1],LeftUpLeg:[.3,-1,.15],LeftLeg:[0,-1,0],drop:.06},
 pitchSet:{RightArm:[-.3,-.7,.4],RightForeArm:[.6,.6,.5],LeftArm:[.3,-.7,.4],LeftForeArm:[-.6,.6,.5]},
 pitchCock:{Spine:[0,1,-.1],RightArm:[-1,.2,-.3],RightForeArm:[-.2,1,-.3],LeftArm:[.6,.1,.8],LeftForeArm:[0,.3,1],LeftUpLeg:[.2,-.2,.95],LeftLeg:[0,-1,.2]},
 pitchThrow:{Spine:[0,1,.6],RightArm:[-.2,.3,1],RightForeArm:[.2,-.4,.9],LeftArm:[.8,-.6,-.2],LeftForeArm:[.3,-.8,0],LeftUpLeg:[.15,-.8,.6],LeftLeg:[0,-1,-.1],RightUpLeg:[-.15,-.7,-.7],RightLeg:[0,-.4,-.9]},
 butterfly:{Spine:[0,1,.2],RightUpLeg:[-.25,-.6,.75],RightLeg:[-.9,-.35,-.25],LeftUpLeg:[.25,-.6,.75],LeftLeg:[.9,-.35,-.25],RightArm:[-.7,-.3,.6],RightForeArm:[-.2,.1,1],LeftArm:[.8,-.1,.6],LeftForeArm:[.3,.3,.9],drop:.42},
 stickReady:{Spine:[0,1,.75],RightArm:[-.3,-.7,.6],RightForeArm:[.2,-.6,.8],LeftArm:[.4,-.4,.8],LeftForeArm:[-.4,-.4,.8],RightUpLeg:[-.2,-1,.7],RightLeg:[0,-1,-.45],LeftUpLeg:[.2,-1,.7],LeftLeg:[0,-1,-.45],drop:.14},
 stickShoot:{Spine:[.2,1,.5],RightArm:[.1,-.5,.85],RightForeArm:[.4,-.3,.85],LeftArm:[.6,0,.8],LeftForeArm:[.5,.3,.8],RightUpLeg:[-.2,-1,.5],RightLeg:[0,-1,-.3],LeftUpLeg:[.2,-1,.6],LeftLeg:[0,-1,-.35],drop:.1}};
export function setPose(ath,p,w=1){const P=typeof p==='string'?POSES[p]:p;ath.pose=P||{};ath.w=P&&Object.keys(P).length?w:0;ath.drop=(P&&P.drop||0)*clamp(w,0,1)}

// ------------------------------------------------------------------ gear: uniforms with numbers, helmets, faces, worn on the skeleton
// Each piece rides a bone: every frame it takes the bone's world position and turn (not its scale) plus its own offset.
const _gm=new THREE.Matrix4(),_gp=new THREE.Vector3(),_gq=new THREE.Quaternion(),_gs=new THREE.Vector3(),_go=new THREE.Matrix4(),_one=new THREE.Vector3(1,1,1);
function syncGear(ath){ath.obj.updateMatrixWorld(true);_go.copy(ath.obj.matrixWorld).invert();
 for(const g of ath.gear){const b=ath.bones[g.bone];if(!b)continue;b.matrixWorld.decompose(_gp,_gq,_gs);_gm.compose(_gp,_gq,_one).multiply(g.off);g.mesh.matrix.copy(_go).multiply(_gm)}}
export function wear(ath,{bone,mesh,pos=[0,0,0],rot=[0,0,0]}){mesh.matrixAutoUpdate=false;mesh.traverse(n=>{if(n.isMesh){n.castShadow=true;n.frustumCulled=false}if(n!==mesh)n.matrixAutoUpdate=true});
 const off=new THREE.Matrix4().compose(new THREE.Vector3(...pos),new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),_one);ath.obj.add(mesh);ath.gear.push({bone,mesh,off});return mesh}
const fab=(color,o={})=>new THREE.MeshPhysicalMaterial({color,roughness:o.r??.85,metalness:0,sheen:o.sheen??.25,sheenColor:new THREE.Color(color).multiplyScalar(1.4),sheenRoughness:.5,side:o.side??THREE.FrontSide});
function numberTex(num,col,trim,name){return canvasTex(512,256,(c,w,h)=>{c.fillStyle=col;c.fillRect(0,0,w,h);noise(c,w,h,.05,6000);
 // the shirt wraps around: the middle of the texture is his back, the two ends meet on his chest
 c.fillStyle=trim;c.fillRect(0,0,w,10);c.fillRect(0,h-12,w,12);c.textAlign='center';c.textBaseline='middle';c.lineWidth=8;c.strokeStyle=trim;c.fillStyle='#ffffff';
 c.font='900 118px "Barlow Condensed",Impact,sans-serif';c.strokeText(num,w*.5,h*.58);c.fillText(num,w*.5,h*.58);
 if(name){c.font='800 30px "Barlow Condensed",Impact,sans-serif';c.fillStyle=trim;c.fillText(name,w*.5,h*.2);c.fillStyle='#ffffff'}
 c.font='900 62px "Barlow Condensed",Impact,sans-serif';c.strokeText(num,0,h*.45);c.fillText(num,0,h*.45);c.strokeText(num,w,h*.45);c.fillText(num,w,h*.45)})}
// a uniform for each sport: main colour, trim colour, number, name on the back
export function kit(sport,col,trim,num='',name=''){const G=[];const add=(bone,mesh,pos,rot)=>G.push({bone,mesh,pos,rot});
 const shirt=(rTop,rBot,len,y,sleeve)=>{const g=new THREE.CylinderGeometry(rTop,rBot,len,24,1,true);g.scale(1,1,.84);const m=new THREE.Mesh(g,fab('#ffffff',{side:THREE.DoubleSide}));m.material.map=numberTex(num,col,trim,name);
  add('Spine1',m,[0,y,0]);
  // sleeves ride the upper arms (those bones point along their own x axis: +x on the left arm, -x on the right)
  if(sleeve)for(const [s,sx] of [['Left',1],['Right',-1]])add(s+'Arm',new THREE.Mesh(new THREE.CylinderGeometry(.075,.068,sleeve===2?.26:.15,14,1,true),fab(col,{side:THREE.DoubleSide})),[sx*(sleeve===2?.12:.06),0,0],[0,0,Math.PI/2])};
 const shorts=(c2,len=.26)=>{const g=new THREE.CylinderGeometry(.17,.2,len,20,1,true);g.scale(1,1,.78);add('Hips',new THREE.Mesh(g,fab(c2,{side:THREE.DoubleSide})),[0,-.06,0])};
 const socks=c2=>{for(const s of ['Left','Right'])add(s+'Leg',new THREE.Mesh(new THREE.CylinderGeometry(.062,.052,.3,12,1,true),fab(c2,{side:THREE.DoubleSide})),[0,-.24,0])};
 const legs=(c2,len=.4)=>{for(const s of ['Left','Right'])add(s+'UpLeg',new THREE.Mesh(new THREE.CylinderGeometry(.088,.07,len,14,1,true),fab(c2,{side:THREE.DoubleSide})),[0,-len/2-.02,0])};
 const boots=(c2,blade)=>{for(const s of ['Left','Right']){const b=new THREE.Mesh(new THREE.BoxGeometry(.088,.11,.25),new THREE.MeshStandardMaterial({color:c2,roughness:.45}));
  if(blade){const bl=new THREE.Mesh(new THREE.BoxGeometry(.012,.05,.3),new THREE.MeshStandardMaterial({color:'#e5e7eb',metalness:.9,roughness:.2}));bl.position.y=-.08;b.add(bl)}add(s+'Foot',b,[0,-.07,.05])}};
 const shell=(c2,r=.135)=>new THREE.Mesh(new THREE.SphereGeometry(r,28,18,0,Math.PI*2,0,Math.PI*.58),new THREE.MeshPhysicalMaterial({color:c2,roughness:.25,clearcoat:1,clearcoatRoughness:.1,metalness:.1}));
 const hair=(c2='#1c1917')=>{const h=new THREE.Mesh(new THREE.SphereGeometry(.112,20,12,0,Math.PI*2,0,Math.PI*.5),new THREE.MeshStandardMaterial({color:c2,roughness:.9}));h.scale.set(1.02,.95,1.12);add('Head',h,[0,.1,-.004])};
 if(sport==='football'){const h=shell(col,.145);const mask=new THREE.Group();const mm=new THREE.MeshStandardMaterial({color:'#9ca3af',metalness:.8,roughness:.3});
   for(let k=0;k<3;k++){const bar=new THREE.Mesh(new THREE.TorusGeometry(.13,.009,6,20,Math.PI*.75),mm);bar.rotation.set(Math.PI/2,0,Math.PI*1.125);bar.position.y=-.02-k*.04;mask.add(bar)}
   const st=new THREE.Mesh(new THREE.BoxGeometry(.03,.003,.29),new THREE.MeshStandardMaterial({color:trim}));st.position.y=.145;h.add(st,mask);add('Head',h,[0,.08,.01]);
   shirt(.24,.18,.44,.08,true);
   const pads=new THREE.Mesh(new THREE.SphereGeometry(.25,20,10,0,Math.PI*2,0,Math.PI*.35),fab(col));pads.scale.set(1,.55,.75);add('Spine2',pads,[0,.1,0]);
   shorts('#e5e7eb',.32);legs('#e5e7eb');socks(col);boots('#111827')}
 else if(sport==='hockey'){const h=shell(col,.14);const vis=new THREE.Mesh(new THREE.SphereGeometry(.142,20,8,-Math.PI*.35,Math.PI*.7,Math.PI*.45,Math.PI*.17),new THREE.MeshPhysicalMaterial({color:'#e0f2fe',transparent:true,opacity:.35,roughness:.05,side:THREE.DoubleSide}));h.add(vis);add('Head',h,[0,.07,0]);
   shirt(.25,.22,.62,-.02,2);shorts('#111827',.36);legs(col);socks(col);boots('#111827',1);
   for(const s of ['Left','Right'])add(s+'Hand',new THREE.Mesh(new THREE.BoxGeometry(.11,.13,.12),fab('#111827')),[0,.05,0])}
 else if(sport==='goalie'){const m=shell('#f8fafc',.15);const cage=new THREE.Mesh(new THREE.SphereGeometry(.15,12,6,-Math.PI*.4,Math.PI*.8,Math.PI*.4,Math.PI*.35),new THREE.MeshStandardMaterial({color:'#111827',wireframe:true}));m.add(cage);add('Head',m,[0,.06,0]);
   shirt(.3,.25,.55,.05,2);shorts(col,.34);boots('#111827',1);
   // leg pads on the shins and thighs, a catching glove on the left hand, a blocker on the right: they move with his body
   const padM=new THREE.MeshPhysicalMaterial({color:'#f8fafc',roughness:.55,clearcoat:.4}),trimM=new THREE.MeshStandardMaterial({color:col,roughness:.6});
   for(const s of ['Left','Right']){const sh=new THREE.Mesh(new THREE.BoxGeometry(.19,.5,.15),padM);const st=new THREE.Mesh(new THREE.BoxGeometry(.195,.06,.155),trimM);st.position.y=.08;sh.add(st);add(s+'Leg',sh,[0,-.22,.05]);
    add(s+'UpLeg',new THREE.Mesh(new THREE.BoxGeometry(.19,.3,.15),padM),[0,-.22,.06])}
   const gl=new THREE.Mesh(new THREE.CylinderGeometry(.14,.12,.07,18),padM);add('LeftHand',gl,[.08,0,0],[0,0,Math.PI/2]);
   add('RightHand',new THREE.Mesh(new THREE.BoxGeometry(.05,.3,.2),trimM),[.06,0,0])}
 else if(sport==='baseball'){const h=shell(col,.118);const brim=new THREE.Mesh(new THREE.CylinderGeometry(.1,.1,.01,20,1,false,-Math.PI/2,Math.PI),new THREE.MeshStandardMaterial({color:col,roughness:.4}));brim.position.set(0,.012,.075);brim.scale.set(1,1,.9);h.add(brim);add('Head',h,[0,.115,.005]);
   shirt(.2,.18,.46,.06,true);shorts('#f1f5f9',.42);legs('#f1f5f9',.36);socks(col);boots('#111827')}
 else if(sport==='soccer'||sport==='keeper'){hair();shirt(.19,.17,.46,.06,sport==='keeper'?2:true);shorts(sport==='keeper'?'#111827':'#f8fafc',.24);socks(col);boots('#0b0f19');
   if(sport==='keeper')for(const s of ['Left','Right'])add(s+'Hand',new THREE.Mesh(new THREE.BoxGeometry(.1,.15,.05),fab('#f8fafc')),[0,.06,0])}
 else if(sport==='basketball'){hair();shirt(.18,.18,.48,.05,false);shorts(col,.36);boots('#f8fafc');const hb=new THREE.Mesh(new THREE.TorusGeometry(.1,.018,8,24),fab(trim));hb.rotation.x=Math.PI/2;add('Head',hb,[0,.1,0])}
 return G}
// a face on the head bone: eyes with whites and irises, brows, ears, a nose and a mouth
export function face(skin){const G=[],dark=new THREE.Color(skin).multiplyScalar(.82);const add=(mesh,pos,rot)=>G.push({bone:'Head',mesh,pos,rot});
 const white=new THREE.MeshStandardMaterial({color:'#f1f5f9',roughness:.3}),iris=new THREE.MeshStandardMaterial({color:'#2b1a10',roughness:.2}),brow=new THREE.MeshStandardMaterial({color:'#1c1917',roughness:.9}),skinM=new THREE.MeshStandardMaterial({color:dark,roughness:.65});
 for(const sx of [-1,1]){const e=new THREE.Mesh(new THREE.SphereGeometry(.013,12,8),white);e.scale.set(1.25,.72,.5);const ir=new THREE.Mesh(new THREE.SphereGeometry(.0075,10,8),iris);ir.position.z=.008;e.add(ir);add(e,[sx*.036,.09,.124]);
  add(new THREE.Mesh(new THREE.BoxGeometry(.034,.007,.01),brow),[sx*.037,.112,.122],[0,0,-sx*.12]);
  const ear=new THREE.Mesh(new THREE.SphereGeometry(.024,10,8),skinM);ear.scale.set(.35,1,.7);add(ear,[sx*.094,.075,.005])}
 const nose=new THREE.Mesh(new THREE.ConeGeometry(.013,.04,10),skinM);nose.rotation.x=1.25;add(nose,[0,.064,.14]);
 add(new THREE.Mesh(new THREE.BoxGeometry(.032,.005,.008),new THREE.MeshStandardMaterial({color:'#7f3b2c',roughness:.6})),[0,.036,.124]);
 return G}
export const SKIN=['#8d5524','#c68642','#e0ac69','#5c3a1e','#f1c27d','#a0673f'];
// a player in uniform: a random skin tone, a face, the sport's kit
export function player(sport,col,trim,num,name=''){const sk=SKIN[Math.floor(Math.random()*SKIN.length)];return athlete({skin:sk,gear:[...face(sk),...kit(sport,col,trim,String(num),name)]})}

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
