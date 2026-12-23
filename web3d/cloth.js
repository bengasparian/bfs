// What the athletes are made of: skin, eyes, hair, cloth, leather and painted shells, each worked out pixel by pixel.
// Every pattern is drawn on the resting body (the varying vB, in metres: x = his left, y = up, z = the way he faces), so a stripe,
// a hem or a number sits still on the cloth and folds with it as he moves. The models carry two numbers per point: how much open
// sky it sees (red: soft contact shading under the chin, in the armpits, between the fingers) and how far it is from the edge of its
// piece of cloth (green: collars, cuffs and hems). Models and the skin map: research/athlete_build.py.
import * as THREE from 'three';
const V={value:null};const C=c=>new THREE.Color(c);
const NOISE=`
varying vec3 vB;varying vec3 vBN;
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return vn(p)*.55+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.15;}
float band(float x,float a,float b){float w=fwidth(x)*.7+1e-5;return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x));}
float over(float x,float a){float w=fwidth(x)*.7+1e-5;return smoothstep(a-w,a+w,x);}
`;
// hooks a pattern into three's own lighting: `body` sets col, rgh (roughness) and hgt (height in metres, for bumps)
// extra.keepMap: a floor or a field (its own picture, no numbers per point); extra.out: a last word on the finished colour
// ------------------------------------------------------------------ one body for every part of him
// Each player has his own build: x muscle (0 lean .. 1 jacked), y weight carried at the middle (0 none .. 1 a lineman), z neck and
// shoulders, w limbs. Skin, cloth and pads all swell by the same field, worked out from where a point sits on the resting body, so
// nothing pokes through anything. The cloth also moves: five springs (shirt tail, each leg of the shorts, each sleeve) trail the body,
// and the folds follow what the arms, spine and hips are doing.
const BODY=`uniform vec4 uBody;
float gs(float x,float c,float s){x=(x-c)/s;return exp(-x*x);}
float bodyAmt(vec3 p,vec3 n){float ax=abs(p.x),arm=smoothstep(.19,.25,ax)*step(1.2,p.y),tr=(1.-smoothstep(.17,.24,ax))*step(.93,p.y)*(1.-smoothstep(1.46,1.50,p.y)),leg=1.-smoothstep(.90,.97,p.y),m=uBody.x,h=uBody.y,o=0.;
 o+=arm*(1.-smoothstep(.66,.74,ax))*(m*(.013*gs(ax,.24,.055)+.011*gs(ax,.345,.07)+.008*gs(ax,.555,.06))+uBody.w*.006+h*.012*gs(ax,.33,.13));
 o+=tr*(m*(.013*gs(p.y,1.335,.07)*max(0.,n.z)+.014*gs(p.y,1.27,.09)*abs(n.x)+.010*gs(p.y,1.36,.08)*max(0.,-n.z))+h*(.052*gs(p.y,1.09,.13)*(.35+.65*max(0.,n.z))+.018*gs(p.y,1.30,.12)));
 o+=(1.-smoothstep(.20,.26,ax))*uBody.z*(.016*gs(p.y,1.475,.035)*step(.02,ax)+.011*gs(p.y,1.525,.030));
 o+=leg*smoothstep(.14,.24,p.y)*(m*(.012*gs(p.y,.76,.11)*(.6+.4*n.z)+.009*gs(p.y,.41,.07)*(.45+.55*max(0.,-n.z)))+uBody.w*.005+h*(.020*gs(p.y,.86,.12)+.009*gs(p.y,.42,.12)));return o;}
`;
const V4=(...a)=>({value:new THREE.Vector4(...a)}),still=()=>({uBody:V4(0,0,0,0),uLag:{value:Array.from({length:5},()=>new THREE.Vector3())},uAct:V4(0,0,0,0),uHip:V4(0,0,0,0),uT:{value:0}});
let CUR=still();
export function dress(b){CUR=still();if(!b)return CUR;CUR.uBody.value.set(b.muscle??.5,b.weight??0,b.neck??.5,b.limb??0);return CUR}
// the springs: what the cloth hangs from, how far it may swing, how stiff it is and how slowly it settles
const HANG=[['Hips',null,.0,.075,95,9],['LeftUpLeg','LeftLeg',.62,.085,80,7.5],['RightUpLeg','RightLeg',.62,.085,80,7.5],['LeftArm','LeftForeArm',.55,.040,160,11],['RightArm','RightForeArm',.55,.040,160,11]];
const _p=new THREE.Vector3(),_e=new THREE.Vector3(),_f=new THREE.Vector3(),_iq=new THREE.Quaternion();
export function swing(ath,dt){const U=ath.dyn;if(!U||dt<=0)return;const B=ath.bones,K=U.s||(U.s=HANG.map(()=>({x:null,v:new THREE.Vector3()})));dt=Math.min(dt,.05);U.uT.value+=dt;ath.model.getWorldQuaternion(_iq).invert();
 HANG.forEach(([a,b,at,mx,k,c],i)=>{const A=B[a],Z=b&&B[b];if(!A)return;_p.setFromMatrixPosition(A.matrixWorld);if(Z){_e.setFromMatrixPosition(Z.matrixWorld);_f.copy(_e).sub(_p);_p.addScaledVector(_f,at);_f.normalize()}const s=K[i];if(!s.x||s.x.distanceToSquared(_p)>.36){s.x=_p.clone();s.v.set(0,0,0)}
  // cloth has weight: under a raised thigh or arm it hangs straight down from it
  const lift=Z?Math.sqrt(Math.max(0,1-Math.max(0,-_f.y)**2)):0,n=Math.max(1,Math.ceil(dt/.012)),h=dt/n;for(let q=0;q<n;q++){s.v.x+=((_p.x-s.x.x)*k-s.v.x*c)*h;s.v.y+=((_p.y-s.x.y)*k-s.v.y*c-k*lift*(i<3?.040:.014))*h;s.v.z+=((_p.z-s.x.z)*k-s.v.z*c)*h;s.x.addScaledVector(s.v,h)}
  _e.copy(s.x).sub(_p);const l=_e.length();if(l>mx){_e.multiplyScalar(mx/l);s.x.copy(_p).add(_e);s.v.multiplyScalar(.6)}U.uLag.value[i].copy(_e).applyQuaternion(_iq)});
 // what the joints are doing, for the folds: arms up, how far the chest is turned from the hips, how bent he is, each hip
 const dir=(a,b)=>{_p.setFromMatrixPosition(B[a].matrixWorld);return _e.setFromMatrixPosition(B[b].matrixWorld).sub(_p).normalize().applyQuaternion(_iq)},z=1-Math.exp(-dt*14),to=(o,k,v)=>{o[k]+=(v-o[k])*z},W=U.uAct.value,H=U.uHip.value;
 to(W,'x',dir('LeftArm','LeftForeArm').y*.5+.5);to(W,'y',dir('RightArm','RightForeArm').y*.5+.5);dir('LeftShoulder','RightShoulder');const a1=Math.atan2(_e.z,-_e.x);dir('LeftUpLeg','RightUpLeg');const a0=Math.atan2(_e.z,-_e.x);to(W,'z',Math.max(-1,Math.min(1,Math.atan2(Math.sin(a1-a0),Math.cos(a1-a0))*1.4)));to(W,'w',1-Math.max(0,dir('Hips','Neck').y));
 to(H,'x',Math.max(0,dir('LeftUpLeg','LeftLeg').z));to(H,'y',Math.max(0,dir('RightUpLeg','RightLeg').z));to(H,'z',-dir('LeftLeg','LeftFoot').z);to(H,'w',-dir('RightLeg','RightFoot').z)}
export function hook(m,key,body,uni={},extra={}){m.vertexColors=!extra.keepMap;const D=extra.keepMap?null:CUR;if(D)uni={...uni,...D};
 m.onBeforeCompile=s=>{Object.assign(s.uniforms,uni);
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vB;varying vec3 vBN;'+(D?BODY:'')+(extra.vpars||'')).replace('#include <begin_vertex>','#include <begin_vertex>\nvB=position;vBN=normal;'+(D?'transformed+=normal*bodyAmt(position,normal);':'')+(extra.vert||'')).replace('#include <skinning_vertex>','#include <skinning_vertex>\n'+(extra.skin||''));
  let f=s.fragmentShader.replace('#include <common>','#include <common>\n'+NOISE+(D?'uniform vec4 uBody,uAct,uHip;\n':'')+(extra.pars||''))
   .replace('#include <color_fragment>',`vec3 B=vB,col=diffuseColor.rgb;float ax=abs(B.x),ao=${extra.keepMap?'1.':'clamp(vColor.r,0.,1.)'},hem=${extra.keepMap?'0.':'clamp(vColor.g,0.,1.)*.06'},rgh=roughness,hgt=0.,mtl=metalness;\n${body}\ndiffuseColor.rgb=col;`)
   .replace('#include <roughnessmap_fragment>','float roughnessFactor=rgh;').replace('#include <metalnessmap_fragment>','float metalnessFactor=mtl;')
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
{vec3 P=-vViewPosition,sx=dFdx(P),sy=dFdy(P),r1=cross(sy,normal),r2=cross(normal,sx);float d=dot(sx,r1)*faceDirection;vec2 dh=clamp(vec2(dFdx(hgt),dFdy(hgt)),-.004,.004);vec3 nn=abs(d)*normal-sign(d)*(dh.x*r1+dh.y*r2);float nl=dot(nn,nn);if(nl>1e-24&&nl<1e6)normal=nn/sqrt(nl);}`)
   .replace('#include <aomap_fragment>',`{float a=mix(1.,ao,.9);reflectedLight.indirectDiffuse*=a;reflectedLight.indirectSpecular*=a*a;reflectedLight.directDiffuse*=mix(1.,a,.45);reflectedLight.directSpecular*=mix(1.,a,.7);${extra.light||''}${extra.keepMap?'':'{vec3 upv=normalize((viewMatrix*vec4(0.,1.,-.35,0.)).xyz);float rm=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.2)*smoothstep(.05,.85,dot(normal,upv));reflectedLight.directSpecular+=(diffuseColor.rgb*.7+.12)*vec3(.92,1.,1.14)*rm*1.5*mix(.4,1.,a);}'}}`);
  if(extra.keepMap)f=f.replace('#include <map_fragment>','');if(extra.out)f=f.replace('#include <opaque_fragment>',extra.out+'\n#include <opaque_fragment>');
  if(extra.wrap)f=f.replace('#include <lights_physical_pars_fragment>',THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert','vec3 wr=vec3(.34,.13,.07);reflectedLight.directDiffuse+=directLight.color*pow(clamp((vec3(dot(geometryNormal,directLight.direction))+wr)/(1.+wr),0.,1.),vec3(1.15))*BRDF_Lambert'));   // light spreads under skin before it comes back out, red the furthest
  s.fragmentShader=f};
 m.customProgramCacheKey=()=>key;m.userData.envMul??=4;return m}
// ------------------------------------------------------------------ skin
let SKINMAP=null;const skinMap=()=>{if(!SKINMAP){SKINMAP=new THREE.TextureLoader().load(new URL('../assets3d/skin.webp',import.meta.url).href);SKINMAP.anisotropy=4}return SKINMAP};
// o: hair colour, beard (0 none .. 1 full stubble), scalp (cropped hair showing below a cap), glove (batting gloves' colour), band (wristband colour)
export function skinMat(tone,o={}){const u={uMap:{value:skinMap()},uHair:{value:C(o.hair||'#15100c')},uBeard:{value:o.beard??.4},uScalp:{value:o.scalp??.8},uGlove:{value:C(o.glove||'#000')},uBand:{value:C(o.band||'#000')},uKit:{value:new THREE.Vector2(o.glove?1:0,o.band?1:0)},uSeed:{value:o.seed??Math.random()*50},uBare:{value:new THREE.Vector2(o.bare?1:0,o.sweat||0)},uHurt:V4(0,0,0,0)};if(o.live)Object.assign(o.live,u);
 return hook(new THREE.MeshStandardMaterial({color:tone,roughness:.55}),'bfs-skin',`
float hd=step(1.49,B.y)*step(ax,.125);float n1=fbm(B*24.+uSeed),n2=vn(B*140.+uSeed),lum=dot(col,vec3(.3,.6,.1));vec3 tone=col;
col*=1.+(n1-.5)*.22+(n2-.5)*.10;col=mix(col,col*vec3(1.08,.93,.88),smoothstep(.45,.8,fbm(B*9.+uSeed*2.)));
float flush=.75*exp(-dot(B-vec3(0.,1.622,.128),B-vec3(0.,1.622,.128))/.00030)+.5*exp(-pow(length(vec3(ax,B.yz)-vec3(.043,1.622,.095))/.022,2.))+.8*hd*smoothstep(.080,.092,ax);
flush+=.35*exp(-pow((ax-.49)/.03,2.))*step(1.2,B.y)+.55*exp(-pow((ax-.86)/.012,2.))+.3*exp(-pow((B.y-.53)/.05,2.));col=mix(col,col*vec3(1.16,.80,.74),clamp(flush,0.,1.)*.6);
float palm=step(.79,ax)*smoothstep(.2,.8,-vBN.y);col=mix(col,mix(tone,vec3(.72,.44,.33),.45)*1.05,palm*.7);
float fr=length(fwidth(B)),f1=1.-smoothstep(.0004,.0014,fr),f2=1.-smoothstep(.0012,.0035,fr);hgt=f1*(vn(B*620.)-.5)*.00016+f2*(vn(B*vec3(260.,170.,260.))-.5)*.00014+(n1-.5)*.0007*(1.-hd*.6);rgh=.57-.08*hd+(n2-.5)*.14*f2;
if(hd>.5){vec3 k=texture2D(uMap,vec2((vMapUv.x-.625)/.375,1.-(vMapUv.y-.15625)/.71875)).rgb;float grain=.55+.9*vn(B*900.);
 rgh-=.10*exp(-pow(length(vec2(ax,B.y-1.70)-vec2(0.,0.))/.045,2.))+.10*exp(-pow(length(vec2(ax,B.y-1.632))/.022,2.));
 col=mix(col,mix(tone*vec3(.86,.52,.50),vec3(.50,.20,.19),.25),k.r*.72);rgh=mix(rgh,.36,k.r*.7);hgt+=k.r*(vn(B*vec3(900.,80.,300.))-.5)*.00035;
 col=mix(col,uHair*1.4,k.g*.93);hgt+=k.g*vn(B*vec3(500.,900.,500.))*.0004;
 float bd=clamp(k.b*2.08,0.,1.)*(1.-step(.52,k.b)),sc=smoothstep(.55,.95,k.b);
 col=mix(col,mix(col*.52,uHair,.35),clamp(bd*uBeard*grain,0.,.85));col=mix(col,uHair*1.15,clamp(sc*uScalp*(.55+.6*grain),0.,.96));rgh=mix(rgh,.8,sc*uScalp*.7);}
{ // the muscles under the skin: deltoid, biceps and triceps with the groove between them, forearm, quads, knee, calf, collarbones, neck
 float m=.35+.85*uBody.x,mh=0.,arm=smoothstep(.185,.225,ax)*smoothstep(1.2,1.3,B.y);vec2 a2=vec2(B.z+.022,B.y-1.437);float th=atan(a2.y,a2.x);   // 0 = the front of the arm (biceps), +-pi = the back (triceps)
 float up=exp(-pow((ax-.345)/.075,2.)),gr=exp(-pow((abs(abs(th)-1.62))/.26,2.));mh+=arm*up*(.0042*exp(-pow(th/.8,2.))+.0040*exp(-pow((3.1416-abs(th))/.8,2.))-.0034*gr);
 float dl=ax-(.285+.030*cos(th*2.));mh+=arm*(-.0030*exp(-pow(dl/.012,2.))+.0030*exp(-pow((ax-.235)/.035,2.)));
 float fa=exp(-pow((ax-.545)/.075,2.));mh+=arm*fa*(.0030*cos(th*2.+.6)-.0022*exp(-pow((th-.9)/.22,2.))-.0018*exp(-pow((th+2.1)/.22,2.)));mh+=arm*.0024*exp(-pow((ax-.472)/.018,2.))*smoothstep(1.4,2.2,abs(th));
 float vn1=abs(B.z+.022-.018-.010*sin(ax*34.)),vn2=abs(B.y-1.437-.012-.012*sin(ax*27.+1.));mh+=arm*uBody.x*.0011*smoothstep(.44,.52,ax)*(1.-smoothstep(.70,.76,ax))*(exp(-pow(vn1/.0022,2.))*step(0.,B.y-1.437)+exp(-pow(vn2/.0022,2.))*step(0.,B.z+.022));
 float lx=B.x-sign(B.x)*.104,in_=-lx*sign(B.x);float qd=(1.-smoothstep(.90,.95,B.y))*smoothstep(.12,.16,B.y),fr_=smoothstep(-.012,.012,B.z);
 mh+=qd*fr_*(.0030*exp(-pow((B.y-.62)/.035,2.)-pow((in_-.030)/.022,2.))+.0024*exp(-pow((B.y-.655)/.05,2.)-pow((in_+.036)/.022,2.))-.0026*exp(-pow((B.y-.70)/.10,2.))*exp(-pow((abs(lx)-.020)/.007,2.)));
 mh+=qd*fr_*(.0050*exp(-pow((B.y-.530)/.022,2.)-pow(lx/.022,2.))-.0028*exp(-pow((B.y-.498)/.010,2.))*exp(-pow(lx/.035,2.))+.0026*exp(-pow(lx/.008,2.))*smoothstep(.16,.22,B.y)*(1.-smoothstep(.44,.48,B.y)));
 mh+=qd*(1.-fr_)*(.0040*exp(-pow((B.y-.415)/.055,2.)-pow((abs(lx)-.022)/.018,2.))-.0034*exp(-pow((B.y-.40)/.07,2.))*exp(-pow(lx/.007,2.))-.0030*exp(-pow((B.y-.335)/.014,2.)));
 float tr=(1.-smoothstep(.17,.21,ax))*smoothstep(.98,1.04,B.y)*(1.-smoothstep(1.53,1.57,B.y)),cb=smoothstep(.012,.035,ax)*(1.-smoothstep(.13,.18,ax))*smoothstep(-.02,.02,B.z);mh+=tr*cb*(.0024*exp(-pow((B.y-1.452-.10*(ax-.09))/.010,2.))-.0016*exp(-pow((B.y-1.470-.10*(ax-.09))/.012,2.)));
 mh+=tr*smoothstep(1.455,1.485,B.y)*.0026*exp(-pow((ax-.030-(B.y-1.455)*.35)/.012,2.))*smoothstep(-.03,.02,B.z);
 mh*=m*(1.-smoothstep(1.50,1.54,B.y)*(1.-smoothstep(.12,.16,ax)));hgt+=mh;col*=1.+clamp(mh*70.,-.20,.10);}
if(uBare.x>.5){ // a bare chest: the pectorals and the line under them, the breastbone, six packs of the stomach and their borders, the ribs' muscles, shoulder blades, spine
 float tk=(1.-smoothstep(.185,.215,ax))*smoothstep(1.02,1.06,B.y)*(1.-smoothstep(1.47,1.50,B.y)),fr_=smoothstep(.10,.45,vBN.z),bk=smoothstep(.10,.45,-vBN.z),y=B.y,lean=.45+.55*uBody.x,b=0.;
 float sd=B.x>0.?1.:-1.,wv=(fbm(B*vec3(13.,17.,13.)+uSeed)-.5);float pc=y-(1.279+2.9*(ax-.050)*(ax-.050)+wv*.012);b+=fr_*(.0040*exp(-pow((ax-.078)/.055,2.)-pow((y-1.335)/.040,2.))-.0025*exp(-pow(pc/.013,2.))*smoothstep(.010,.045,ax)*(1.-smoothstep(.125,.165,ax)));
 b-=fr_*.0028*exp(-pow((B.x+wv*.006)/.012,2.))*smoothstep(1.10,1.15,y)*(1.-smoothstep(1.38,1.44,y));
 float ab=fr_*smoothstep(1.03,1.06,y)*(1.-smoothstep(1.245,1.285,y));float rw=(y-1.086+sd*.006+.35*ax*(y-1.10)*4.+wv*.016)/.057;b+=ab*(.0032*exp(-pow((ax-.036)/.022,2.))*(.35+.65*sin(3.1416*fract(rw)))-.0016*exp(-pow((ax-.069-.13*max(0.,y-1.16)+wv*.01)/.014,2.)));
 float sr=fr_*smoothstep(.105,.13,ax)*(1.-smoothstep(.155,.18,ax))*smoothstep(1.14,1.18,y)*(1.-smoothstep(1.24,1.29,y));b+=sr*.0014*sin((y+ax*1.5+wv*.03)*150.);
 b+=(1.-fr_)*(1.-bk)*.0008*sin((y+B.z*.8+wv*.03)*100.)*smoothstep(1.13,1.17,y)*(1.-smoothstep(1.25,1.30,y));
 b+=bk*(-.0040*exp(-pow(ax/.014,2.))*smoothstep(1.05,1.10,y)+.0038*exp(-pow((ax-.032)/.018,2.))*(1.-smoothstep(1.24,1.32,y))+.0036*exp(-pow((ax-.095-.35*(y-1.36))/.024,2.)-pow((y-1.36)/.055,2.))-.0026*exp(-pow((ax-.066-.30*(y-1.36))/.012,2.)-pow((y-1.355)/.06,2.))+.0030*exp(-pow((ax-.135)/.030,2.)-pow((y-1.26)/.07,2.))-.0020*exp(-pow((y-1.30+.55*(ax-.10))/.014,2.))*smoothstep(.06,.09,ax));
 b*=tk*lean;hgt+=b;col*=1.+clamp(b*58.,-.16,.08);
 float np=length(vec2(ax-.098,y-1.306));float nw=fr_*tk*(1.-smoothstep(.0105,.0135,np+(n2-.5)*.004));col=mix(col,tone*vec3(.62,.42,.38),nw*.8);hgt+=fr_*tk*.0022*exp(-pow(np/.0036,2.))+nw*(n2-.5)*.0006;
 // sweat: a wet sheen first on the brow, chest and shoulders, then beads
 float wt=uBare.y*smoothstep(.25,.75,n1+.35*uBare.y);rgh=mix(rgh,.24,wt*.72);float bd2=f2*wt*step(.62,vn(B*310.+uSeed));hgt+=bd2*.00035;col*=1.-.07*wt;
 // what the punches have done: a swelling, darkening eye on either side, a red nose and cheeks, red ribs
 float eL=exp(-dot(B-vec3(.036,1.640,.112),B-vec3(.036,1.640,.112))/.00055),eR=exp(-dot(B-vec3(-.036,1.640,.112),B-vec3(-.036,1.640,.112))/.00055);float el=clamp(eL*uHurt.x+eR*uHurt.y,0.,1.);
 col=mix(col,tone*vec3(.50,.24,.32),el*.75);hgt+=el*.0016;float nk=exp(-dot(B-vec3(0.,1.612,.135),B-vec3(0.,1.612,.135))/.0009)*uHurt.z+.5*uHurt.z*exp(-pow(length(vec3(ax,B.yz)-vec3(.052,1.612,.095))/.026,2.));col=mix(col,tone*vec3(1.05,.42,.38),clamp(nk,0.,1.)*.6);
 float rb=uHurt.w*tk*smoothstep(.35,.7,fbm(B*17.+3.))*exp(-pow((y-1.20)/.075,2.))*smoothstep(.03,.08,ax);col=mix(col,tone*vec3(1.08,.50,.46),rb*.65);}
if(uKit.x>.5){float g=over(ax,.752);col=mix(col,uGlove*(.85+.3*fbm(B*160.)),g);rgh=mix(rgh,.7,g);hgt+=g*(vn(B*300.)-.5)*.0004+.0012*band(ax,.752,.775);}
if(uKit.y>.5){float g=band(ax,.700,.742)*step(1.2,B.y);col=mix(col,uBand,g);rgh=mix(rgh,.95,g);hgt+=g*(.002+.0004*sin(ax*2600.));}
`,u,{wrap:true,pars:'uniform sampler2D uMap;uniform vec3 uHair,uGlove,uBand;uniform float uBeard,uScalp,uSeed;uniform vec2 uKit,uBare;uniform vec4 uHurt;varying vec2 vMapUv;',vpars:'varying vec2 vMapUv;',vert:'vMapUv=uv;',out:'if(!gl_FrontFacing)outgoingLight=diffuseColor.rgb*.05;',light:'reflectedLight.indirectDiffuse*=vec3(1.05,.99,.96);reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(1.18,.92,.86),1.-ao);'})}
export function eyeMat(iris){return hook(new THREE.MeshStandardMaterial({color:'#e9e2da',roughness:.12}),'bfs-eye',`
vec2 e=(vMapUv-.5)*2.;float r=length(e),a=atan(e.y,e.x);col=mix(col,vec3(.70,.38,.34),smoothstep(.45,1.,abs(e.x))*.35);
float ir=.435,w=fwidth(r)+.02;vec3 I=uIris*(.55+.75*vn(vec3(a*9.,r*5.,1.)))*(.7+.9*smoothstep(.16,.40,r));I*=1.-.65*smoothstep(ir-.09,ir,r);
col=mix(col,I,1.-smoothstep(ir-w,ir+w,r));col=mix(col,vec3(.008),1.-smoothstep(.17-w,.17+w,r));col*=mix(1.,.38,smoothstep(.05,.62,e.y))*mix(1.,.75,smoothstep(.2,.7,-e.y));ao=1.;`,{uIris:{value:C(iris)}},{pars:'uniform vec3 uIris;varying vec2 vMapUv;',vpars:'varying vec2 vMapUv;',vert:'vMapUv=uv;'})}
// short hair: seven thin shells over the scalp, each pixel kept only where a strand is tall enough to reach it
export function hairMat(c,o={}){return hook(new THREE.MeshStandardMaterial({color:c,roughness:.72,side:THREE.DoubleSide}),'bfs-hair',`
float k=vMapUv.x,h=(vMapUv.y-.5)/8.;vec3 d=normalize(B-vec3(0.,1.69,.0));vec2 g=d.xz/(.55+abs(d.y+.35))*uH.x;vec2 c2=floor(g);float st=fract(sin(dot(c2,vec2(127.1,311.7)))*43758.5);vec2 fr=fract(g)-.5;
float cl=vn(d*uH.y),edge=(vn(B*420.)-.5)*.010+(vn(B*1300.)-.5)*.004;if(h+edge<0.)discard;
if(st>.35+h*28.)discard;float tall=(.35+.65*st)*(.55+.6*cl)*smoothstep(-.006,.05,h);if(k>.01&&(tall<k||length(fr)>.62-.35*k))discard;
col*=(.45+.85*k)*(.7+.6*st);hgt=(vn(d*uH.x*.9)-.5)*.0012;ao=mix(ao,1.,.3)*(.45+.55*k);`,{uH:{value:new THREE.Vector2(o.strand??62,o.clump??26)}},{pars:'uniform vec2 uH;varying vec2 vMapUv;',vpars:'varying vec2 vMapUv;',vert:'vMapUv=uv;'})}
// ------------------------------------------------------------------ cloth. part: 0 shirt, 1 trousers or shorts, 2 socks, 3 gloves, 4 belt, 5 cap, 6 long sleeves
// style: 0 plain, 1 basketball, 2 soccer, 3 football, 4 baseball, 5 hockey. a main colour, b trim, c second trim
export const STYLE={basketball:1,soccer:2,keeper:2,football:3,baseball:4,pitcher:4,hockey:5,goalie:5,boxing:6};
export const PART={shirt:0,pants:1,sock:2,glove:3,belt:4,cap:5,sleeve:6};
export function clothMat(part,style,a,b,c,num){const none=clothMat.none||(clothMat.none=new THREE.DataTexture(new Uint8Array(4),1,1));
 return hook(new THREE.MeshStandardMaterial({color:a,roughness:.82}),'bfs-cloth',`
vec3 A=col,T=uB,U=uC;float n=fbm(B*70.),fr=length(fwidth(B)),fine=1.-smoothstep(.0008,.0030,fr);bool fnt=vBN.z>0.;
hgt=(fbm(B*vec3(22.,11.,22.))-.5)*.0026+(fbm(B*vec3(75.,48.,75.))-.5)*.0008;
float knit=sin(B.x*2100.)*sin(B.y*2100.+B.z*1200.);hgt+=fine*knit*.00012;
{ // folds: where the cloth is pulled it runs in straight lines from what pulls it; where there is too much of it, it piles up
 float F=0.,wp=(fbm(B*vec3(7.,5.,7.))-.5)*1.2,wq=(fbm(B*19.+4.)-.5),tight=uS==3?.45:uS==4?.85:1.;
 if(uP==0){float s=B.x>0.?1.:-1.,rais=B.x>0.?uAct.x:uAct.y;vec2 c=vec2(ax-.185,B.y-1.345);float r=length(c),an=atan(c.x*-1.,-c.y);
  F+=ridge(an*1.75+wp*.8)*exp(-pow((r-.105)/.085,2.))*smoothstep(.02,.07,r)*(.35+.9*rais)*(1.-smoothstep(.20,.26,ax));                                   // from the armpit
  F+=ridge(ax*10.+B.z*6.+wp*1.5+B.y*2.)*(1.-smoothstep(1.02,1.34,B.y))*step(ax,.24)*(uS==3?.30:uS==4?.55:.95);                // hanging drape
  float w0=uS==3||uS==4?1.075:1.03;F+=ridge(B.y*13.+wp*1.7+ax*2.5)*exp(-pow((B.y-w0)/.075,2.))*step(ax,.23)*(.22+2.2*uAct.w);                            // bunched at the waist
  F+=ridge(B.x*(B.z>0.?8.:-8.)*sign(uAct.z)+B.y*10.+wp*1.2)*exp(-pow((B.y-1.17)/.13,2.))*abs(uAct.z)*1.5*step(ax,.24);   // wrung by the turn of the chest
  F+=ridge(ax*19.+wp*1.5)*smoothstep(.24,.30,ax)*(uS==5?.85:.40)*(1.-smoothstep(.72,.76,ax));                          // rings on the sleeve
 }else if(uP==1){float hf=B.x>0.?uHip.x:uHip.y,kn=B.x>0.?uHip.z:uHip.w;vec2 c=vec2(ax-.055,B.y-.885);float r=length(c),an=atan(c.x,-c.y);
  F+=ridge(an*1.6+wp*.8)*smoothstep(.02,.06,r)*exp(-pow((r-.11)/.09,2.))*(.35+1.2*hf);                                                      // from the crotch
  F+=ridge((B.y+ (ax-.1)*.5)*14.+wp*1.5)*exp(-pow((B.y-.90)/.05,2.))*step(0.,B.z)*hf*1.3;                               // the crease of a lifted hip
  if(uS==1||uS==2||uS==5||uS==6)F+=ridge(atan(B.z,ax-.104)*1.27+wp*1.3+B.y*2.)*(1.-smoothstep(.62,.86,B.y))*.85;                  // shorts hang in flutes
  else{F+=ridge(B.y*19.+wp*1.6+ax*4.)*exp(-pow((B.y-.53)/.055,2.))*(.18+1.4*max(0.,kn));if(uS==4)F+=ridge(atan(B.z,ax-.104)*1.27+wp*1.4)*.55*smoothstep(.30,.42,B.y)*(1.-smoothstep(.75,.9,B.y))+ridge(B.y*17.+wp*1.8)*(1.-smoothstep(.30,.46,B.y))*.8;}
 }else if(uP==6)F+=ridge(ax*17.+wp*1.6)*.6;
 F=F*tight*(1.+.5*wq);hgt+=F*.0088;col*=1.+clamp((F-.45)*.20,-.11,.07);}
if(uP==0){
 float neck=step(ax,.17)*step(1.40,B.y),arm=step(.20,ax),bot=1.-step(1.12,B.y);
 if(uS==1){col=mix(col,T,band(hem,.0,.013)*(1.-bot));col=mix(col,U,band(hem,.013,.0165)*(1.-bot));float sd=1.-smoothstep(.030,.034,abs(B.z+.012)-.02*(1.22-B.y));col=mix(col,T,sd*step(.10,ax)*step(B.y,1.27)*.95);hgt+=fine*.0002*step(.35,vn(B*900.));}
 else if(uS==2){float ds=band(fract((B.x+B.y)*26.),.0,.5);col*=1.-.055*ds;col=mix(col,T,band(hem,.0,.014)*(1.-bot));float sh=band(abs(B.z+.022),.0,.011)*step(1.42,B.y)*step(.10,ax);col=mix(col,T,sh*.0);}
 else if(uS==3){col=mix(col,T,neck*band(hem,.0,.013));float s=band(ax,.262,.276)+band(ax,.290,.318);col=mix(col,T,s);col=mix(col,U,band(ax,.276,.290));rgh=.62;hgt+=fine*.0002*step(.4,vn(B*700.));}
 else if(uS==4){col=mix(col,T,band(hem,.002,.009)*(1.-bot));if(fnt&&B.y<1.47){float pl=band(ax,.013,.0155);col=mix(col,T,pl);hgt+=.0006*(1.-smoothstep(.011,.014,ax));float by=mod(B.y-1.035,.078)-.039;float bt=1.-smoothstep(.0045,.0060,length(vec2(B.x,by)));col=mix(col,vec3(.86),bt);hgt+=bt*.0012;}}
 else if(uS==5){float y=B.y;col=mix(col,T,band(y,.945,.995)*step(ax,.30));col=mix(col,U,(band(y,.932,.945)+band(y,.995,1.008))*step(ax,.30));col=mix(col,T,band(ax,.50,.56));col=mix(col,U,band(ax,.487,.50)+band(ax,.56,.573));col=mix(col,T,neck*band(hem,.0,.016));}
 hgt+=.0007*band(hem,.0,.0125);col*=1.-.22*band(hem,.0125,.0140);
 vec2 q=fnt?vec2((.5+B.x/.36)*.5+.5,(B.y-uN.y)/.36):vec2((.5-B.x/.36)*.5,(B.y-uN.x)/.36);float lim=fnt?.5:0.;
 if(uN.z>.5&&ax<.178&&q.y>0.&&q.y<1.&&abs(vBN.z)>.12){vec4 t=texture2D(uNum,q);col=mix(col,t.rgb,t.a);hgt+=t.a*(.0005+fine*.0001*sin((B.x+B.y)*2600.));rgh=mix(rgh,.6,t.a);}
}else if(uP==1){float lx=ax-.104,out_=step(.02,lx),sd=abs(B.z+.004+.10*(B.y-.9)*0.);
 if(uS==1){col=mix(col,T,out_*(1.-smoothstep(.028,.031,sd-.03*(1.-smoothstep(.6,.75,B.y)))));col=mix(col,U,out_*band(sd,.031,.036)*step(.75,B.y));col=mix(col,T,band(hem,.0,.012)*step(B.y,.8));}
 else if(uS==2){col=mix(col,T,out_*band(sd,.0,.010));}
 else if(uS==6){float sp=1.-smoothstep(.030,.032,sd-.06*(1.-smoothstep(.575,.70,B.y)));sp*=1.-step(1.004,B.y);col=mix(col,T,out_*sp);col=mix(col,T,band(hem,.0,.020)*step(B.y,.8));rgh=.30+.12*n;hgt*=.8;}   // satin: a wide side panel and a band at the hem
 else if(uS==3){col=mix(col,T,out_*band(sd,.0,.011));col=mix(col,U,out_*band(sd,.014,.021));rgh=.42;hgt*=.45;}
 else if(uS==4){col=mix(col,T,out_*band(sd,.0,.0055));hgt+=.0007*band(sd,.0,.006)*out_;col*=1.-.03*n;}
 else if(uS==5){col=mix(col,T,out_*band(sd,.0,.022));rgh=.58;hgt+=(fbm(B*vec3(16.,9.,16.))-.5)*.004;}
 hgt+=.0006*band(hem,.0,.013);col*=1.-.20*band(hem,.0130,.0145)*step(B.y,.95);
}else if(uP==2){hgt=(vn(B*vec3(60.,30.,60.))-.5)*.0006+fine*.00025*sin(atan(B.z,B.x-sign(B.x)*.104)*90.);
 if(uS==2){col=mix(col,T,band(B.y,.425,.440)+band(B.y,.448,.463));}else if(uS==3){col=mix(col,T,1.-over(B.y,.24));}
 else if(uS==5){col=mix(col,T,band(B.y,.30,.37));col=mix(col,U,band(B.y,.285,.30)+band(B.y,.37,.385));}else if(uS==4){col=mix(col,T,band(B.y,.36,.37)*0.);}else if(uS==1){col=mix(col,T,band(B.y,.20,.212));}
}else if(uP==3){float w=ax-.76;rgh=.6;hgt=(fbm(B*80.)-.5)*.0012;
 if(uS==5){float seg=min(abs(ax-.815),min(abs(ax-.868),abs(ax-.905)));hgt-=.004*(1.-smoothstep(.002,.007,seg))*step(0.,vBN.y);col=mix(col,T,band(ax,.700,.752)*step(0.,vBN.y));float seam=abs(abs(B.z+.022)-.016);hgt-=.0015*(1.-smoothstep(.001,.004,seam))*step(.80,ax);}
 else{col=mix(col,T,step(.0,vBN.y)*(band(ax,.79,.835)+band(ax,.722,.752)));col=mix(col,vec3(.05),band(ax,.752,.758));hgt-=.0016*(1.-smoothstep(.001,.004,abs(ax-.868)));}
}else if(uP==4&&uS==6){rgh=.42;hgt=fine*.0005*sin(B.y*620.)+(vn(B*90.)-.5)*.0008;col=mix(col,T,band(B.y,1.020,1.026)+band(B.y,1.072,1.078));vec2 q=vec2(.5+B.x/.23,(B.y-1.028)/.042);if(fnt&&uN.z>.5&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){vec4 t=texture2D(uNum,q);col=mix(col,t.rgb,t.a);hgt+=t.a*.0006;}
}else if(uP==4){rgh=.34;hgt=(vn(B*220.)-.5)*.00025;float bk=step(0.,B.z)*band(B.x,-.022,.022);float hole=step(0.,B.z)*band(abs(B.x),.015,.0225);col=mix(col,vec3(.62,.60,.55),bk*hole);mtl=bk*hole*.9;}
else if(uP==5){vec3 q=B-vec3(0.,1.702,.006);float an=atan(q.x,q.z),sm=abs(fract(an/1.0472+.5)-.5)*1.0472*length(q.xz);hgt=(fine*.0002*knit)-.0009*(1.-smoothstep(.0006,.0022,sm))*step(-.01,q.y);float br=step(.115,q.z)*step(q.y,-.002);col=mix(col,T,br);hgt+=br*.0004*sin(length(q.xz*vec2(1.,.62)-vec2(0.,.0))*1050.);
 vec2 t=vec2(.5+q.x/.075,(q.y-.012)/.052);if(q.z>.08&&uN.z>.5&&t.x>0.&&t.x<1.&&t.y>0.&&t.y<1.){vec4 l=texture2D(uNum,t);col=mix(col,l.rgb,l.a);hgt+=l.a*.0016;}}
else if(uP==6){col=mix(col,T,band(hem,.0,.02)*step(.6,ax));rgh=.6;}
col*=.93+.14*n;`,{uB:{value:C(b)},uC:{value:C(c)},uP:{value:part},uS:{value:style},uNum:{value:num?num.tex:none},uN:{value:new THREE.Vector3(num?num.back:0,num?num.front:0,num?1:0)}},
 {pars:'uniform vec3 uB,uC,uN;uniform int uP,uS;uniform sampler2D uNum;float ridge(float x){float a=1.-smoothstep(.10,.32,fwidth(x)),f=1.-abs(fract(x)-.5)*2.;return mix(.38,f*f*(3.-2.*f),a);}',vpars:'uniform int uP,uS;uniform vec3 uLag[5];uniform float uT;',
 // the cloth in motion: the trailing side swings free, the leading side is pressed on the body; loose edges ripple as he runs
 skin:`{float ax=abs(position.x),w=0.;vec3 L=vec3(0.);bool lf=position.x>0.;
 if(uP==0&&ax<.24){w=uS==3||uS==4?.55*gs(position.y,1.06,.055):1.-smoothstep(uS==5?.86:.90,1.28,position.y);L=uLag[0];}
 else if(uP==0){w=smoothstep(.24,uS==5?.70:.40,ax)*(uS==3?.35:1.)*(uS==5?.55:1.);L=lf?uLag[3]:uLag[4];}
 else if(uP==1&&uS!=3&&uS!=4){w=1.-smoothstep(.60,.86,position.y);L=lf?uLag[1]:uLag[2];}
 else if(uP==1&&uS==4){w=.30*gs(position.y,.42,.10);L=lf?uLag[1]:uLag[2];}
 if(w>.001){vec3 N=normalize(objectNormal);float i=dot(L,N);vec3 d=L-N*min(0.,i)*.92;float sp=length(L);d+=N*sin(dot(position,vec3(31.,17.,37.))+uT*17.)*sp*.10;transformed+=d*w;}}`,light:'float nv=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);reflectedLight.indirectDiffuse*=1.+.55*nv;'})}   // the soft bright edge of cloth
// shoes: a sole, an upper with panels and stitching, a tongue and laces
export function shoeMat(a,b,sole,skate){return hook(new THREE.MeshStandardMaterial({color:a,roughness:.5}),'bfs-shoe',`
float lx=(ax-.104),y=B.y,z=B.z+.020;float s=over(y,.0235);col=mix(uC,col,s);rgh=mix(.7,.46,s);
if(uK<.5){col=mix(col,uB,s*band(y+z*.22+sin(z*30.)*.004,.052,.068)*step(.018,abs(lx))*step(-.05,z)*step(z,.10));col=mix(col,col*.72,s*band(length(vec3(lx*1.05,(y-.035)*1.2,z-.150)),.047,.050));
 hgt=(vn(vec3(lx,y,z)*380.)-.5)*.0003+.0016*s*step(y,.036);float gr=(1.-s)*step(.004,y);hgt-=gr*.0012*step(.5,fract(z*90.));}
else{rgh=mix(.5,.30,s);col=mix(col,uB,s*band(z+.25*y,-.045,-.035));col=mix(col,vec3(.10),s*band(y,.026,.034)*0.);hgt=(vn(B*160.)-.5)*.0004-.0008*band(abs(fract(z*13.)-.5),.0,.03);}
float tp=uK<.5?.135:.24;float fr=smoothstep(.2,.6,vBN.y*.55+vBN.z);float lc=s*fr*step(abs(lx),.021)*step(.020,z)*step(z,.098)*step(.05,y);if(uK>.5)lc=s*fr*step(abs(lx),.024)*step(.02,z)*step(z,.11)*step(.055,y);
float p=(uK>.5?y+z*.0:y*.6-z)*78.;float row=abs(fract(p)-.5),x1=abs(fract(p*.5+lx*14.)-.5);float ln=lc*(1.-smoothstep(.17,.26,row));col=mix(col,col*.45,lc*.65);col=mix(col,uL,ln);hgt+=ln*.0022;rgh=mix(rgh,.85,ln);`,
 {uB:{value:C(b)},uC:{value:C(sole)},uL:{value:C('#e8e8e6')},uK:{value:skate?1:0}},{pars:'uniform vec3 uB,uC,uL;uniform float uK;'})}
// painted shells (helmets), steel, leather and pads
export function shellMat(a,b,c,kind){return hook(new THREE.MeshPhysicalMaterial({color:a,roughness:kind===2?.55:.28,clearcoat:kind===2?.1:1,clearcoatRoughness:.06}),'bfs-shell',`
vec3 q=B-vec3(0.,1.70,.008);if(uK<.5){col=mix(col,uB,band(ax,.0,.013)*step(.02,q.y));col=mix(col,uC,band(ax,.013,.021)*step(.02,q.y));}
else if(uK<1.5){col*=1.;}else if(uK<2.5){col=mix(col,uB,band(q.y,-.14,.2)*(1.-smoothstep(.0,.03,abs(ax-.05-q.y*.35))));}
float inn=smoothstep(.35,-.1,dot(normalize(q),vBN));col=mix(col,vec3(.03),inn);rgh=mix(rgh,.9,inn);hgt=(vn(B*55.)-.5)*.00025;`,{uB:{value:C(b)},uC:{value:C(c)},uK:{value:kind||0}},{pars:'uniform vec3 uB,uC;uniform float uK;'})}
export function leatherMat(a,b){return hook(new THREE.MeshStandardMaterial({color:a,roughness:.55}),'bfs-leather',`
float n=fbm(B*60.);hgt=(vn(B*420.)-.5)*.0004+(n-.5)*.0016;float r=abs(fract((B.z+.02)*38.)-.5);col*=.72+.5*n;col=mix(col,col*.55,(1.-smoothstep(.03,.12,r))*step(.86,ax)*.8);float st=band(abs(fract((ax+B.z*.5)*46.)-.5),.0,.10)*step(.93,ax);col=mix(col,uB,st*.6);rgh=.45+.3*n;`,{uB:{value:C(b)}},{pars:'uniform vec3 uB;'})}
export function padMat(a,b){return hook(new THREE.MeshStandardMaterial({color:a,roughness:.5}),'bfs-pad',`
float lx=ax-.112;col=mix(col,uB,band(B.y,.215,.30)*step(B.y,.9)*step(.0,vBN.z)*1.);col=mix(col,uB,band(lx,.085,.2)*step(B.y,.9));col=mix(col,uB,step(1.2,B.y)*band(abs(B.z+.022),.045,.062));hgt=(vn(B*240.)-.5)*.0004+(fbm(B*14.)-.5)*.004;
float sc=fbm(B*vec3(26.,90.,26.));col*=1.-.28*smoothstep(.62,.80,sc);`,{uB:{value:C(b)}},{pars:'uniform vec3 uB;'})}   // scuffs and black puck marks
// boxing gloves: glossy leather over thick padding, a seam round the thumb and across the palm, creases where the fist closes, scuffs as the
// rounds go by; and the long white cuff with its tape
export function gloveMat(a,live){const u={uWear:{value:0}};if(live)live.uWear=u.uWear;return hook(new THREE.MeshPhysicalMaterial({color:a,roughness:.36,clearcoat:.55,clearcoatRoughness:.24}),'bfs-box',`
vec3 q=vec3(ax-.0,B.y-1.437,B.z+.022);float n=fbm(B*34.),g=vn(B*520.);hgt=(g-.5)*.00022+(n-.5)*.0020;float w=ax-.7;
float s1=abs(q.y+.012+.010*sin(ax*40.)),sm=(1.-smoothstep(.0007,.0024,s1))*step(.02,abs(q.z));hgt-=sm*.0016;col*=1.-.35*sm;
float cr=abs(fract(ax*30.+n*1.6+q.z*6.)-.5);hgt-=(1.-smoothstep(.02,.34,cr))*.0013*smoothstep(.010,.035,-q.y);float sc=smoothstep(.58,.80,fbm(B*vec3(28.,70.,28.)+9.))*uWear;col=mix(col,col*.55+.10,sc*.5);rgh=mix(rgh,.72,sc*.7);col*=.86+.28*n;`,u,{pars:'uniform float uWear;'})}
export function cuffMat(a,b){return hook(new THREE.MeshStandardMaterial({color:a,roughness:.62}),'bfs-cuff',`
float n=vn(B*150.);hgt=(n-.5)*.0004;float t=band(ax,.640,.668);col=mix(col,uB,t);hgt+=t*.0008+.0004*sin(atan(B.y-1.437,B.z+.022)*46.)*(1.-t);col*=.92+.12*n;`,{uB:{value:C(b)}},{pars:'uniform vec3 uB;'})}
export const steelMat=c=>hook(new THREE.MeshStandardMaterial({color:c||'#d7dbe0',roughness:.25,metalness:.9}),'bfs-steel','',{});
export const plainMat=(c,r=.6)=>hook(new THREE.MeshStandardMaterial({color:c,roughness:r}),'bfs-plain','',{});
export const visorMat=()=>new THREE.MeshPhysicalMaterial({color:'#dfeaf2',roughness:.04,metalness:0,transparent:true,opacity:.20,clearcoat:1,side:THREE.DoubleSide,depthWrite:false});
