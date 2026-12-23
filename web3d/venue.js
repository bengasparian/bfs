// The places the games are played: the people in the stands, grass, hardwood and ice, floodlights, and the light they all share.
import * as THREE from 'three';
import {hook} from './cloth.js';
const rnd=(a,b)=>a+Math.random()*(b-a);
// ------------------------------------------------------------------ the crowd
// Thousands of upright pictures of real-looking people (assets3d/crowd.webp, drawn by research/crowd_bake.py), all in one draw call.
// They sit; when something happens they rise, throw their arms up and bounce, each in his own time, and phones flash. All of it is
// worked out on the graphics chip, so a cheering crowd costs no more than a quiet one.
let CT=null;const crowdTex=()=>{if(!CT){CT=new THREE.TextureLoader().load(new URL('../assets3d/crowd.webp',import.meta.url).href);CT.colorSpace=THREE.SRGBColorSpace;CT.anisotropy=4}return CT};
export function crowd(scene,rows,o={}){const pal=(o.pal||['#1d4ed8','#f8fafc','#dc2626','#facc15','#111827','#16a34a','#7c3aed','#f97316']).map(c=>new THREE.Color(c));
 // what people really wear to a game: about half are in a team shirt (never quite the same shade), the rest in coats, denim, greys and earth tones
 const STREET=['#2b2f36','#4a4e57','#8b8f96','#c9c6bf','#6b5b4a','#3b4a63','#5a6b7d','#44392f','#7a3b36','#4c5a45','#a89a86','#1c1f26'].map(c=>new THREE.Color(c)),tc=new THREE.Color(),hs={},tint=pal=>{const team=Math.random()<.52,c=(team?pal:STREET)[Math.floor(Math.random()*(team?pal:STREET).length)];tc.copy(c).getHSL(hs);tc.setHSL(hs.h+rnd(-.012,.012),hs.s*rnd(.55,.9),hs.l*rnd(.85,1.1))};
 const P=[],C=[],R=[],ALL=[];for(const r of rows)for(let i=0;i<r.n;i++)ALL.push([r,i]);for(let i=ALL.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[ALL[i],ALL[j]]=[ALL[j],ALL[i]]}
 for(const [r,i] of ALL){if(Math.random()<.05)continue;const p=r.at((i+.15+Math.random()*.5)/r.n),k=rnd(.6,1.05);tint(pal);P.push(p.x,p.y,p.z);C.push(tc.r*k,tc.g*k,tc.b*k);R.push(Math.random(),Math.random(),Math.random(),Math.random())}
 const g=new THREE.InstancedBufferGeometry(),q=new THREE.PlaneGeometry(1.2,1.5);q.translate(0,.75,0);g.index=q.index;g.setAttribute('position',q.attributes.position);g.setAttribute('uv',q.attributes.uv);
 g.setAttribute('aP',new THREE.InstancedBufferAttribute(new Float32Array(P),3));g.setAttribute('aC',new THREE.InstancedBufferAttribute(new Float32Array(C),3));g.setAttribute('aR',new THREE.InstancedBufferAttribute(new Float32Array(R),4));g.instanceCount=P.length/3;   // (in no order, so that leaving some out thins the whole stand)
 
 const u=THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{uT:{value:0},uH:{value:0},uL:{value:new THREE.Color(o.light||'#ffffff').multiplyScalar((o.dim??.2)*2.6)},uMap:{value:null}}]);u.uMap.value=crowdTex();
 const m=new THREE.ShaderMaterial({uniforms:u,fog:true,vertexShader:`attribute vec3 aP,aC;attribute vec4 aR;uniform float uT,uH;varying vec2 vU,vM;varying vec3 vC;varying float vF,vK,vY;
#include <fog_pars_vertex>
void main(){float up=smoothstep(aR.x*.55,aR.x*.55+.3,uH),ph=aR.y*6.283;vec3 c=aP;vec2 d=normalize(cameraPosition.xz-c.xz);float s=.93+fract(aR.z*7.)*.14;
c.y+=.75-.46*(1.-up)+up*abs(sin(uT*(5.+aR.z*3.)+ph))*.13*uH-.06*aR.w;c.xz+=vec2(d.y,-d.x)*sin(uT*(.5+aR.z*.6)+ph)*.022;
float side=aR.w<.5?1.:-1.;c+=vec3(d.y,0.,-d.x)*position.x*s*side;c.y+=position.y*s;c.xz+=d*.12;
float cell=floor(aR.z*15.999);vec2 f=vec2((uv.x+cell)*.0625,uv.y*.25);float row=step(.5,up);vU=f+vec2(0.,.75-.25*row);vM=f+vec2(0.,.25-.25*row);vC=aC;vK=.62+.5*aR.w;vY=uv.y;
vF=step(.9993-uH*.004,fract(sin(dot(vec2(floor(uT*7.+aR.x*9.),aR.y*91.7),vec2(12.9898,78.233)))*43758.5453));
vec4 mvPosition=viewMatrix*vec4(c,1.);gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,fragmentShader:`uniform sampler2D uMap;uniform vec3 uL;varying vec2 vU,vM;varying vec3 vC;varying float vF,vK,vY;
#include <common>
#include <fog_pars_fragment>
void main(){vec4 t=texture2D(uMap,vU);if(t.a<.38)discard;float m=texture2D(uMap,vM).r;vec3 c=mix(t.rgb,t.rgb*vC*1.25,m)*uL*vK*mix(.34,1.3,smoothstep(.12,.8,vY));vec2 p=fract(vU*vec2(16.,4.))-vec2(.5,.52);c+=vF*vec3(3.4,3.6,4.)*exp(-dot(p*vec2(1.2,1.5),p*vec2(1.2,1.5))/.0045);
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}`});
 const mesh=new THREE.Mesh(g,m);mesh.userData.thin=g.instanceCount;mesh.frustumCulled=false;scene.add(mesh);let hype=0,show=0;
 return {mesh,cheer(x=1){hype=Math.max(hype,x)},update(t,dt){hype=Math.max(0,hype-dt*.24);show+=(hype-show)*Math.min(1,dt*5);u.uT.value=t;u.uH.value=Math.min(1,show)}}}
// rows of folding seats, for the steps the crowd sits on
// (lit: how much of the day reaches them, 0 under the lights at night)
export function seatMat(len,color='#16233f',lit=0){const mix=(a,b)=>'#'+new THREE.Color(a).lerp(new THREE.Color(b),lit).getHexString();const c=document.createElement('canvas');c.width=128;c.height=128;const x=c.getContext('2d');x.fillStyle=mix('#0a0d14','#5b6068');x.fillRect(0,0,128,128);
 for(let i=0;i<2;i++){const g=x.createLinearGradient(0,20,0,110);g.addColorStop(0,color);g.addColorStop(1,mix('#05070c',color));x.fillStyle=g;x.beginPath();x.roundRect(6+i*64,16,52,92,9);x.fill();x.fillStyle='rgba(255,255,255,.10)';x.fillRect(10+i*64,20,44,3)}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=THREE.RepeatWrapping;t.repeat.set(len/1.1,1);return new THREE.MeshStandardMaterial({map:t,roughness:.75})}
// ------------------------------------------------------------------ grass
const WP={vpars:'varying vec3 vW;',vert:'vW=(modelMatrix*vec4(position,1.)).xyz;',pars:'varying vec3 vW;'};
// o.dirt: the painted map already shows bare earth (baseball), so brownish places get grit and not blades
export function turfMat(map,o={}){return hook(new THREE.MeshStandardMaterial({map,roughness:.95,color:o.color||'#ffffff',transparent:!!o.fade}),'bfs-turf'+(o.dirt?1:0)+(o.fade?1:0),`
vec4 mp=texture2D(map,vMapUv);col*=mp.rgb;ao=1.;${o.fade?'diffuseColor.a*=mp.a;':''}vec3 w=vW;float fr=length(fwidth(w.xz)),near=1.-smoothstep(.004,.022,fr),mid=1.-smoothstep(.03,.16,fr);float soil=${o.dirt?'smoothstep(.02,.10,mp.r-mp.g*.92)':'0.'},line=smoothstep(.55,.8,min(mp.r,mp.b));
float bl=vn(vec3(w.x*210.,w.z*70.,1.))*.6+vn(vec3(w.x*80.+3.,w.z*34.,2.))*.4,tuft=fbm(vec3(w.x*7.,w.z*7.,3.)),patchy=fbm(vec3(w.x*.42,w.z*.42,5.));
vec3 g=col*(1.+(patchy-.5)*.42);g*=mix(1.,.45+1.1*bl,near*.85*(1.-line*.6));g*=mix(1.,.74+.52*tuft,mid*(1.-line*.5));g=mix(g,g*vec3(1.22,1.06,.72),smoothstep(.55,.85,vn(vec3(w.x*3.1,w.z*3.1,8.)))*.30*(1.-line));g=mix(g,mix(vec3(dot(g,vec3(.3,.6,.1))),g,.70)*vec3(1.0,.90,.84),1.-line);   // real turf is duller and browner than a painted green
float gr=vn(vec3(w.x*150.,w.z*150.,4.)),cl=fbm(vec3(w.x*11.,w.z*11.,6.));vec3 s=col*(.72+.56*cl)*mix(1.,.7+.6*gr,near);col=mix(g,s,soil);hgt=mix((bl-.5)*.010*near+(tuft-.5)*.02*mid,(gr-.5)*.004*near+(cl-.5)*.02*mid,soil);rgh=.96;`,{},{...WP,keepMap:true})}
const dull=c=>{const l=c.r*.3+c.g*.6+c.b*.1;return c.setRGB((l+(c.r-l)*.7),(l+(c.g-l)*.7)*.9,(l+(c.b-l)*.7)*.84)};
// blades of grass standing up around the spot where the play is (moved there by the game). They match the turf under them
export function blades(scene,o={}){const n=o.n||16000,R=o.r||7,g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-1,0,0,1,0,0,.25,1,0],3));const a=new Float32Array(n*4);
 for(let i=0;i<n;i++){const r=Math.sqrt(Math.random())*R,t=Math.random()*6.283;a.set([Math.cos(t)*r,Math.sin(t)*r,Math.random()*3.14,Math.random()],i*4)}g.setAttribute('aB',new THREE.InstancedBufferAttribute(a,4));g.instanceCount=n;
 const u=THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{uC:{value:dull(new THREE.Color(o.color||'#2f6b2c'))},uR:{value:R},uK:{value:o.light??1},uH:{value:o.h||.034}}]);
 const m=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:u,fog:true,side:THREE.DoubleSide,vertexShader:`attribute vec4 aB;uniform float uR,uH;varying float vY,vN;
#include <fog_pars_vertex>
void main(){float e=1.-smoothstep(uR*.6,uR,length(aB.xy)),h=uH*(.5+.8*aB.w)*e;vec3 p=vec3(aB.x,0.,aB.y);vec2 d=vec2(cos(aB.z),sin(aB.z));p.xz+=d*position.x*.0042+vec2(d.y,-d.x)*position.y*h*(.3+.6*fract(aB.w*7.));p.y=position.y*h;vY=position.y;vN=aB.w;
vec4 mvPosition=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,fragmentShader:`uniform vec3 uC;uniform float uK;varying float vY,vN;
#include <common>
#include <fog_pars_fragment>
void main(){vec3 c=uC*(.42+.95*clamp(vY,0.,1.))*(.75+.55*fract(vN*13.))*mix(vec3(1.),vec3(1.25,1.08,.62),step(.86,fract(vN*29.)))*uK;gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}`}));m.frustumCulled=false;scene.add(m);return m}
// ------------------------------------------------------------------ polished floors: hardwood and ice, with a true reflection of the arena
// kind 'wood' or 'ice'. The reflection (S.mirror) is drawn only at full quality; below that the floor keeps its shine from the lights.
export function floorMat(map,kind,M){const ice=kind==='ice';return hook(new THREE.MeshStandardMaterial({map,roughness:ice?.22:.34}),'bfs-floor-'+kind,`
vec4 mp=texture2D(map,vMapUv);col*=mp.rgb;ao=1.;vec3 w=vW;float fr=length(fwidth(w.xz)),near=1.-smoothstep(.002,.012,fr),mid=1.-smoothstep(.01,.06,fr);`+(ice?`
float sc=0.;for(int i=0;i<4;i++){float a=float(i)*1.9+.4;vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*w.xz;float r=vn(vec3(q.x*1.3,q.y*.35,float(i)));float v_=q.x*2.3+r*2.6,g_=max(length(vec2(dFdx(v_),dFdy(v_)))/max(fr*.7,1e-5),.6);sc+=smoothstep(.007+fr*.5,.001,abs(fract(v_)-.5)/g_)*smoothstep(.45,.62,vn(vec3(q*vec2(.8,.5),float(i)+9.)));}
float snow=smoothstep(.5,.9,fbm(vec3(w.x*3.,w.z*3.,2.)));col=mix(col,vec3(.93,.96,1.),clamp(sc*.5*mid+snow*.14,0.,1.));rgh=.16+.35*clamp(sc*mid+snow*.6,0.,1.);hgt=(fbm(vec3(w.x*5.,w.z*5.,1.))-.5)*.0022-sc*.0006*near;`:`
float gn=vn(vec3(w.x*170.,w.z*5.,1.))*.6+vn(vec3(w.x*420.,w.z*11.,2.))*.4;col*=mix(1.,.84+.32*gn,mid*.8);float sm=fbm(vec3(w.x*1.7,w.z*1.7,4.));rgh=.24+.22*sm;hgt=(fbm(vec3(w.x*2.2,w.z*1.1,6.))-.5)*.0016;`),
 {uMir:{value:M?M.texture:null},uMM:{value:M?M.matrix:new THREE.Matrix4()},uOn:M?M.on:{value:0}},{pars:'varying vec3 vW;uniform sampler2D uMir;uniform mat4 uMM;uniform float uOn;',vpars:'varying vec3 vW;',vert:WP.vert,
 out:`if(uOn>.5){vec4 q=uMM*vec4(vW,1.);vec2 c=q.xy/q.w+normal.xy*${ice?'.030':'.022'};float b=${ice?'.0022':'.0035'}*(1.+roughnessFactor*3.);vec3 r=texture2D(uMir,c).rgb*.28;for(int i=1;i<5;i++){float k=float(i)*b;r+=(texture2D(uMir,c+vec2(k*.35,k)).rgb+texture2D(uMir,c-vec2(k*.35,k)).rgb)*.09;}
 float nv=clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.),F=${ice?'.06+.70':'.05+.62'}*pow(1.-nv,${ice?'3.2':'3.6'});outgoingLight=mix(outgoingLight,r,clamp(F*(1.-roughnessFactor*.7),0.,.8));}`,keepMap:true})}
export function mirror(S){const cam=new THREE.PerspectiveCamera(),rt=new THREE.WebGLRenderTarget(512,512,{type:THREE.HalfFloatType,samples:0}),M={texture:rt.texture,matrix:new THREE.Matrix4(),on:{value:0},hide:[],on_:true},d=new THREE.Vector3(),q=new THREE.Vector3(),bias=new THREE.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
 M.render=()=>{const c=S.camera,r=S.renderer;c.updateMatrixWorld();const h=Math.min(640,Math.round(r.domElement.height*.5)),w=Math.round(h*c.aspect);if(rt.width!==w||rt.height!==h)rt.setSize(w,h);
  c.getWorldPosition(q);c.getWorldDirection(d);cam.position.set(q.x,-q.y,q.z);cam.up.set(0,1,0);cam.lookAt(q.x+d.x,-(q.y+d.y),q.z+d.z);cam.projectionMatrix.copy(c.projectionMatrix);cam.projectionMatrixInverse.copy(c.projectionMatrixInverse);cam.updateMatrixWorld();cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  M.matrix.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);const vis=M.hide.map(o=>o.visible);M.hide.forEach(o=>o.visible=false);const sa=r.shadowMap.autoUpdate;r.shadowMap.autoUpdate=false;M.on.value=0;r.setRenderTarget(rt);r.clear();r.render(S.scene,cam);r.setRenderTarget(null);r.shadowMap.autoUpdate=sa;M.hide.forEach((o,i)=>o.visible=vis[i]);M.on.value=1};return M}
// ------------------------------------------------------------------ light
// what shiny things see around them: a night stadium (banks of floodlights over dark stands) or an arena (rows of lights overhead)
export function surroundings(renderer,kind,ground){const s=new THREE.Scene(),b=(c,k=1)=>new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(k),side:THREE.BackSide}),add=(g,m,x=0,y=0,z=0)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);s.add(o);return o};
 if(kind==='day'||kind==='dusk'){const D=kind==='day';add(new THREE.SphereGeometry(50,24,16),b(D?'#7fa9dc':'#4a5a86',D?1.05:.8));add(new THREE.CylinderGeometry(49,49,26,32,1,true),b(D?'#dfe9f5':'#c39a90',D?1.15:.8),0,8,0);add(new THREE.CylinderGeometry(47,47,13,32,1,true),b(D?'#51617c':'#2b3350',.8),0,2,0);
   const f=add(new THREE.CircleGeometry(48,32),new THREE.MeshBasicMaterial({color:new THREE.Color(ground).multiplyScalar(D?1.5:.9)}),0,-1.7,0);f.rotation.x=-Math.PI/2;const u=add(new THREE.CircleGeometry(D?4:6,20),new THREE.MeshBasicMaterial({color:new THREE.Color(D?'#fff3dc':'#ffd0a0').multiplyScalar(D?70:22),side:THREE.DoubleSide}),18,D?40:14,14);u.lookAt(0,0,0);const pm=new THREE.PMREMGenerator(renderer),t=pm.fromScene(s,.02).texture;pm.dispose();return t}
  add(new THREE.SphereGeometry(50,24,16),b(kind==='arena'?'#1a2233':'#101a33'));add(new THREE.CylinderGeometry(49,49,20,32,1,true),b('#2b3347',.9),0,4,0);const f=add(new THREE.CircleGeometry(48,32),new THREE.MeshBasicMaterial({color:ground}),0,-1.7,0);f.rotation.x=-Math.PI/2;
 const lamp=(x,y,z,w,h,k)=>{const o=add(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color('#fff8ec').multiplyScalar(k),side:THREE.DoubleSide}),x,y,z);o.lookAt(0,0,0)};
 if(kind==='arena')for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)lamp(i*8,22,j*8,3.2,1.4,14);else for(let i=0;i<10;i++){const a=i/10*Math.PI*2+.3;lamp(Math.sin(a)*42,20+(i%2)*3,Math.cos(a)*42,9,3.4,18)}
 const pm=new THREE.PMREMGenerator(renderer),t=pm.fromScene(s,.02).texture;pm.dispose();return t}
let HT=null;
// the glare round a bank of floodlights
export function glare(scene,p,size=9,k=.55,color='#fff3dc'){if(!HT){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.12,'rgba(255,255,255,.55)');g.addColorStop(.35,'rgba(255,255,255,.14)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128);HT=new THREE.CanvasTexture(c)}
 const s=new THREE.Sprite(new THREE.SpriteMaterial({map:HT,color,transparent:true,opacity:k,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));s.position.copy(p);s.scale.setScalar(size);scene.add(s);return s}
// a night sky over a lit ground: dark overhead, a soft haze from the lights lower down, thin cloud and a few faint stars
export function nightSky(scene,o={}){const m=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{uA:{value:new THREE.Color(o.top||'#02040b')},uB:{value:new THREE.Color(o.haze||'#1b2740')}},vertexShader:'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 vD;uniform vec3 uA,uB;float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n1(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
#include <common>
void main(){vec3 d=normalize(vD);float e=max(d.y,0.);vec2 q=d.xz/(e+.18);float c=n1(q*1.3)*.55+n1(q*3.1+4.)*.3+n1(q*7.+9.)*.15;vec3 col=mix(uB,uA,1.-exp(-e*5.5));col+=uB*smoothstep(.45,.95,c)*.42*exp(-e*1.4);
vec2 g=vec2(atan(d.x,d.z)*70.,d.y*90.);float s=h1(floor(g));col+=vec3(.55,.6,.7)*step(.9955,s)*smoothstep(.32,.05,length(fract(g)-.5))*smoothstep(.12,.5,e)*.5;gl_FragColor=vec4(col+(h1(gl_FragCoord.xy)-.5)*.004,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`});const s=new THREE.Mesh(new THREE.SphereGeometry(o.r||400,32,16),m);s.renderOrder=-9;scene.add(s);return s}
// ------------------------------------------------------------------ the time of day
// An outdoor game is played under the lights, on a sunny afternoon or as the sun goes down: hour() picks one (__bfs3dHour: for the tests). It
// only changes how the place looks. st: what the stage is told; the rest is what sky(), daylight() and the games' own lamps read
const HOUR={night:{k:'night'},
 day:{k:'day',lit:.8,st:{bg:'#a8c4e0',env:'day',envI:.5,exposure:.86,bloom:.12},fog:['#b3c9de',150,520],hemi:['#cfe0f7','#55613d',.55],key:['#fff0d6',4.7],fans:.50,lamp:'#8d96a3',sky:['#2f6fc4','#c3dbf0','#ffffff',.9]},
 dusk:{k:'dusk',lit:.3,st:{bg:'#4a4766',env:'dusk',envI:.62,exposure:.95,bloom:.28},fog:['#5d5b78',120,400],hemi:['#a9b2e0','#2f3626',.70],key:['#ffdfbd',2.9],fans:.30,lamp:'',sky:['#26356b','#d9977c','#f0a58e',.7]}};
export const hour=()=>HOUR[window.__bfs3dHour]||HOUR[(r=>r<.4?'night':r<.76?'day':'dusk')(Math.random())];
// the sky for that hour, the haze far off, and the two lights of the game set to it
export function sky(scene,H,o={}){if(H.k==='night')return nightSky(scene,o);scene.fog=new THREE.Fog(...H.fog);const [a,b,c,k]=H.sky;
 const m=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{uA:{value:new THREE.Color(a)},uB:{value:new THREE.Color(b)},uC:{value:new THREE.Color(c)},uK:{value:k}},vertexShader:'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 vD;uniform vec3 uA,uB,uC;uniform float uK;float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n1(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float cl(vec2 q){return n1(q)*.5+n1(q*2.1+3.)*.26+n1(q*4.3+7.)*.15+n1(q*8.7+1.)*.09;}
#include <common>
void main(){vec3 d=normalize(vD);float e=max(d.y,0.);vec3 col=mix(uB,uA,1.-exp(-e*3.4));vec2 q=d.xz/(e+.22)*1.15;float c=smoothstep(.50,.78,cl(q)),lit=clamp(.62+1.6*(cl(q)-cl(q+vec2(.16,.12))),0.,1.);col=mix(col,uC*mix(.62,1.12,lit),c*uK*smoothstep(.015,.16,e));
gl_FragColor=vec4(col+(h1(gl_FragCoord.xy)-.5)*.004,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`});const s=new THREE.Mesh(new THREE.SphereGeometry(o.r||400,32,16),m);s.renderOrder=-9;scene.add(s);return s}
export function daylight(H,key,hemi,fill){if(H.k==='night')return;key.color.set(H.key[0]);key.intensity=H.key[1];hemi.color.set(H.hemi[0]);hemi.groundColor.set(H.hemi[1]);hemi.intensity=H.hemi[2];if(fill)fill.intensity*=.5}
// ------------------------------------------------------------------ the soccer ball: 12 pentagons and 20 hexagons, worked out exactly (which
// face each point of the ball lies on), with the seams pressed in. Drawn once and wrapped round a sphere
export function soccerBall(R,dark='#15181d'){const f=(1+Math.sqrt(5))/2,V=[];for(const a of [-1,1])for(const b of [-f,f]){V.push([0,a,b],[a,b,0],[b,0,a])}const n=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)},P5=V.map(n),P6=[];
 for(let i=0;i<12;i++)for(let j=i+1;j<12;j++)for(let k=j+1;k<12;k++){const d=(a,b)=>P5[a][0]*P5[b][0]+P5[a][1]*P5[b][1]+P5[a][2]*P5[b][2];if(d(i,j)>.4&&d(j,k)>.4&&d(i,k)>.4)P6.push(n([0,1,2].map(q=>P5[i][q]+P5[j][q]+P5[k][q])))}
 const W=768,H=384,mk=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c},c1=mk(),c2=mk(),x1=c1.getContext('2d'),x2=c2.getContext('2d'),A=x1.createImageData(W,H),B=x2.createImageData(W,H),D=new THREE.Color(dark),dk=[D.r,D.g,D.b].map(v=>Math.pow(v,1/2.2)*255);
 for(let y=0;y<H;y++){const t=(y+.5)/H*Math.PI,st=Math.sin(t),ct=Math.cos(t);for(let x=0;x<W;x++){const p=(x+.5)/W*Math.PI*2,X=-Math.cos(p)*st,Y=ct,Z=Math.sin(p)*st;let a=-9,b=-9,five=false;
  for(let k=0;k<32;k++){const c=k<12?P5[k]:P6[k-12],d=(X*c[0]+Y*c[1]+Z*c[2])/(k<12?2.32744:2.26728);if(d>a){b=a;a=d;five=k<12}else if(d>b)b=d}
  const s=Math.min(1,(a-b)/.0042),i=(y*W+x)*4,g=.965+Math.random()*.035;for(let q=0;q<3;q++)A.data[i+q]=(five?dk[q]:[240,241,238][q])*g*(.55+.45*s);A.data[i+3]=255;const h=255*Math.min(1,(a-b)/.008);B.data[i]=B.data[i+1]=B.data[i+2]=h;B.data[i+3]=255}}
 x1.putImageData(A,0,0);x2.putImageData(B,0,0);const t1=new THREE.CanvasTexture(c1);t1.colorSpace=THREE.SRGBColorSpace;t1.anisotropy=8;const t2=new THREE.CanvasTexture(c2);
 const m=new THREE.Mesh(new THREE.SphereGeometry(R,48,32),new THREE.MeshPhysicalMaterial({map:t1,bumpMap:t2,bumpScale:1.6,roughness:.42,clearcoat:.35,clearcoatRoughness:.35}));m.castShadow=true;return m}
// a goal net: a mesh of cords, drawn as a picture fine enough to read as string
export function netTexture(rx,ry,dia=false){const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.lineWidth=5;x.lineCap='round';for(let i=0;i<=4;i++){const p=i*64;for(const [a,b,d,e] of dia?[[p,0,p+256,256],[p-256,0,p,256],[p,0,p-256,256],[p+256,0,p,256]]:[[p,0,p,256],[0,p,256,p]]){x.strokeStyle='rgba(120,126,134,.9)';x.beginPath();x.moveTo(a+1.5,b+1.5);x.lineTo(d+1.5,e+1.5);x.stroke();x.strokeStyle='rgba(244,246,248,1)';x.lineWidth=3.6;x.beginPath();x.moveTo(a,b);x.lineTo(d,e);x.stroke();x.lineWidth=5}}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=8;return t}
