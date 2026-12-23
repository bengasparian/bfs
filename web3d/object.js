// The one live 3D canvas of the site's pages (the games have their own). It is lent to whichever object is on show: the ball beside the lead story,
// a trophy, and so on. The page always has a still picture of the same thing first; this loads later, only where there is power to spare,
// and draws only while something moves: a turn when it arrives, then only when the pointer or the page does. Nothing is drawn for
// a picture that is off the screen or a tab nobody is looking at.
//   show(slot, name)  slot: the element round the still picture (.hob), name: basketball, trophy ... or me:hockey, your own player    hide()
import * as THREE from 'three';
import {GLTFLoader} from '../vendor/three/examples/jsm/loaders/GLTFLoader.js';
import {built} from './built.js';
import {MeshoptDecoder} from '../vendor/three/examples/jsm/libs/meshopt_decoder.module.js';
// how each one is held for its picture: the same angles as in research/hero_blender.py (z up there, y up here)
const POSE={basketball:[18,-14,24],soccer:[12,8,18],baseball:[20,-20,38],football:[52,-24,16],puck:[16,-10,-20],trophy:[0,0,-10],helmet:[0,0,34],glove:[0,-26,32]},LENS={football:101,trophy:92,glove:112},R=Math.PI/180;
const held=n=>{const p=POSE[n]||[0,0,0],Z=new THREE.Matrix4().makeRotationZ(p[2]*R),Y=new THREE.Matrix4().makeRotationY(p[1]*R),X=new THREE.Matrix4().makeRotationX(p[0]*R),up=new THREE.Matrix4().makeRotationX(-Math.PI/2);
 return new THREE.Quaternion().setFromRotationMatrix(up.clone().multiply(Z).multiply(Y).multiply(X).multiply(up.clone().invert()))};
let G=null;const files={};
function make(){const cv=document.createElement('canvas');cv.className='hobc';cv.setAttribute('aria-hidden','true');const r=new THREE.WebGLRenderer({canvas:cv,alpha:true,antialias:true,powerPreference:'low-power'});r.toneMapping=THREE.AgXToneMapping??THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.25;
 const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(23.9,1,1,30);
 // the light of a stadium, for reflections too: two banks of lamps, a big soft one in front, pink on one side and cyan on the other
 const L=new THREE.Scene(),lamp=(x,y,z,w,h,c,k)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(k),side:THREE.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);L.add(m)};
 L.background=new THREE.Color('#0a0e1c');for(const s of [1,-1])for(let i=0;i<4;i++)for(let j=0;j<2;j++)lamp(s*(3.4+i*.55),4.6+j*.6,1.6-i*.5,.4,.4,'#fff5e6',70);lamp(-2.5,3.2,6,3.2,3.2,'#fff8ee',3.6);lamp(4.4,.6,-2.6,1.3,4,'#ff2aa8',26);lamp(-4.4,.4,-2.8,1.3,4,'#17b8ff',22);lamp(0,4,-5,2,2,'#cfe4ff',8);
 const pm=new THREE.PMREMGenerator(r);scene.environment=pm.fromScene(L,.01).texture;pm.dispose();
 const key=new THREE.DirectionalLight('#fff6ea',1.5);key.position.set(-2.5,4.2,5);const pink=new THREE.DirectionalLight('#ff2aa8',2.6),cy=new THREE.DirectionalLight('#17b8ff',2.2);pink.position.set(4.4,.6,-2.2);cy.position.set(-4.4,.4,-2.4);scene.add(key,pink,cy);
 const hold=new THREE.Group();scene.add(hold);
 // the graphics chip was taken away (sleep, a driver starting anew): back to the still picture, and a new canvas next time
 cv.addEventListener('webglcontextlost',()=>{if(G&&G.cv===cv){hide();G=null}});return {cv,r,scene,cam,hold,slot:null,name:'',raf:0,mx:0,my:0,x:0,y:0,sp:0,on:false}}
const load=n=>files[n]??=new Promise((ok,no)=>{const l=new GLTFLoader();l.setMeshoptDecoder(MeshoptDecoder);l.load(new URL('../assets3d/ob/'+n+'.glb',import.meta.url).href,g=>{g.scene.traverse(o=>{if(o.isMesh){o.material.envMapIntensity=1;for(const k of ['map','normalMap','roughnessMap'])if(o.material[k])o.material[k].anisotropy=8}});ok(g.scene)},undefined,no)});
// your own player, the way you made him, standing easy: he breathes for a few seconds and whenever the pointer moves, then he is a still
async function mine(sp){const C=await import('./core.js'),a=await C.myMan(sp);C.leave(a);/* (he is only a picture: no game may bump into him) */const o=new THREE.Group();a.look=null;a.play('idle');a.obj.position.y=-.98;o.add(a.obj);for(let i=0;i<4;i++)a.update(1/60);
 if(sp==='boxing'){C.setPose(a,{Spine:[.05,1,.16],hR:[-.12,1.44,.30],hL:[.10,1.46,.42],eR:[-.7,-1,.1],eL:[.7,-1,.1],gR:1,gL:1,RightUpLeg:[-.20,-1,-.10],RightLeg:[-.02,-1,-.22],LeftUpLeg:[.16,-1,.24],LeftLeg:[0,-1,-.16]},1);for(let i=0;i<40;i++)a.update(1/60)}
 o.userData.tick=dt=>a.update(dt);o.userData.free=()=>C.forget(a);return o}
const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
function frame(now){const g=G;g.raf=0;if(!g.on||!g.seen||document.hidden)return;const dt=Math.min(.05,(now-(g.last||now))/1000);g.last=now;if(g.tick){g.tick(dt||1/60);g.stay-=dt}const k=1-Math.exp(-dt*5);g.x+=(g.mx-g.x)*k;g.y+=(g.my-g.y)*k;g.sp*=Math.exp(-dt*1.7);
 const e=new THREE.Euler(g.y*.32,g.x*.62-g.sp*2.2,0);g.hold.quaternion.setFromEuler(e).multiply(g.base);g.r.render(g.scene,g.cam);if(!g.shown){g.shown=true;g.slot.classList.add('live')}
 if(g.sp>.002||g.stay>0||Math.abs(g.mx-g.x)+Math.abs(g.my-g.y)>.002)g.raf=requestAnimationFrame(frame);else g.last=0}
const kick=()=>{if(G&&G.on&&!G.raf&&G.seen)G.raf=requestAnimationFrame(frame)};
function size(){const g=G,b=g.cv.clientWidth,h=g.cv.clientHeight;/* (its own size on the page, not the frame's: a ball stays round) */if(!b||!h)return;g.r.setPixelRatio(Math.min(devicePixelRatio||1,1.5));g.r.setSize(b,h,false);g.cam.aspect=b/h;g.cam.updateProjectionMatrix();if(!g.raf&&g.shown)g.r.render(g.scene,g.cam);kick()}
let io=null,ro=null,bound=false,ask=0,want=null,own=null;
// your own player is kept for as long as he looks the same
const LOOK=()=>{let s='';try{for(const k of Object.keys(localStorage).sort())if(/^bfs(m|me|p)/.test(k))s+=k+localStorage.getItem(k)}catch(e){}return s};
async function mineOnce(n){const k=n+LOOK();if(own&&own.k===k)return own.p;const was=own;own={k,p:mine(n)};if(was)was.p.then(m=>{G&&G.hold.remove(m);setTimeout(m.userData.free,1500)},()=>{});own.p.catch(()=>{own=null});return own.p}
export async function show(slot,name){if(!slot||calm())return false;if(want===slot&&slot.dataset.ob3===name)return false;/* (on its way already) */const my=++ask;want=slot;slot.dataset.ob3=name;const mineToo=()=>my===ask&&slot.isConnected,me=name.startsWith('me:');let model;try{model=me?await mineOnce(name.slice(3)):await load(name)}catch(e){if(my===ask)want=null;throw e}if(!mineToo()){if(my===ask)want=null;return false}want=null;G??=make();const g=G;if(g.slot===slot&&g.name===name)return true;off();g.slot=slot;g.name=name;g.on=true;g.shown=false;g.seen=false;g.base=me?new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),.42):held(name);g.tick=me?model.userData.tick:null;g.stay=me?4:0;g.hold.clear();g.hold.add(model);
 g.cam.position.set(0,name==='puck'?3:me?.25:.55,8.6);g.cam.lookAt(0,{trophy:.02,puck:.05}[name]||0,0);g.cam.fov=me?14.8:2*Math.atan(18/(LENS[name]||128))/R;g.x=g.mx=g.y=g.my=0;g.sp=.55;slot.appendChild(g.cv);await built(g.r,g.scene,g.cam,()=>G===g&&g.slot===slot);if(G!==g||g.slot!==slot)return false;size();
 io??=new IntersectionObserver(E=>{for(const e of E)if(G&&G.slot===e.target){G.seen=e.isIntersecting;kick()}});ro??=new ResizeObserver(()=>{if(G&&G.on)size()});io.observe(slot);ro.observe(slot);
 if(!bound){bound=true;addEventListener('pointermove',e=>{if(!G||!G.on||e.pointerType!=='mouse'||!G.seen)return;const b=G.slot.getBoundingClientRect(),t=v=>Math.max(-1,Math.min(1,v));G.mx=t((e.clientX-b.left-b.width/2)/700);G.my=t((e.clientY-b.top-b.height/2)/500);if(G.tick)G.stay=1.5;kick()},{passive:true});
  let y=scrollY;addEventListener('scroll',()=>{if(G&&G.on&&G.seen){G.sp=Math.max(-.5,Math.min(.5,G.sp+(scrollY-y)*.0006));kick()}y=scrollY},{passive:true});document.addEventListener('visibilitychange',kick)}
 return true}
export function hide(){ask++;want=null;off()}
function off(){const g=G;if(!g||!g.on)return;g.on=false;cancelAnimationFrame(g.raf);g.raf=0;g.last=0;if(io&&g.slot)io.unobserve(g.slot);if(ro&&g.slot)ro.unobserve(g.slot);if(g.slot)g.slot.classList.remove('live');g.cv.remove();g.slot=null;g.name=''}
export const busy=()=>!!(G&&G.raf);
