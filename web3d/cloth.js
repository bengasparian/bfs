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
export function hook(m,key,body,uni={},extra={}){m.vertexColors=!extra.keepMap;
 m.onBeforeCompile=s=>{Object.assign(s.uniforms,uni);
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vB;varying vec3 vBN;'+(extra.vpars||'')).replace('#include <begin_vertex>','#include <begin_vertex>\nvB=position;vBN=normal;'+(extra.vert||''));
  let f=s.fragmentShader.replace('#include <common>','#include <common>\n'+NOISE+(extra.pars||''))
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
export function skinMat(tone,o={}){const u={uMap:{value:skinMap()},uHair:{value:C(o.hair||'#15100c')},uBeard:{value:o.beard??.4},uScalp:{value:o.scalp??.8},uGlove:{value:C(o.glove||'#000')},uBand:{value:C(o.band||'#000')},uKit:{value:new THREE.Vector2(o.glove?1:0,o.band?1:0)},uSeed:{value:o.seed??Math.random()*50}};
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
if(uKit.x>.5){float g=over(ax,.752);col=mix(col,uGlove*(.85+.3*fbm(B*160.)),g);rgh=mix(rgh,.7,g);hgt+=g*(vn(B*300.)-.5)*.0004+.0012*band(ax,.752,.775);}
if(uKit.y>.5){float g=band(ax,.700,.742)*step(1.2,B.y);col=mix(col,uBand,g);rgh=mix(rgh,.95,g);hgt+=g*(.002+.0004*sin(ax*2600.));}
`,u,{wrap:true,pars:'uniform sampler2D uMap;uniform vec3 uHair,uGlove,uBand;uniform float uBeard,uScalp,uSeed;uniform vec2 uKit;varying vec2 vMapUv;',vpars:'varying vec2 vMapUv;',vert:'vMapUv=uv;',light:'reflectedLight.indirectDiffuse*=vec3(1.05,.99,.96);reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(1.18,.92,.86),1.-ao);'})}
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
export const STYLE={basketball:1,soccer:2,keeper:2,football:3,baseball:4,pitcher:4,hockey:5,goalie:5};
export const PART={shirt:0,pants:1,sock:2,glove:3,belt:4,cap:5,sleeve:6};
export function clothMat(part,style,a,b,c,num){const none=clothMat.none||(clothMat.none=new THREE.DataTexture(new Uint8Array(4),1,1));
 return hook(new THREE.MeshStandardMaterial({color:a,roughness:.82}),'bfs-cloth',`
vec3 A=col,T=uB,U=uC;float n=fbm(B*70.),fr=length(fwidth(B)),fine=1.-smoothstep(.0008,.0030,fr);bool fnt=vBN.z>0.;
hgt=(fbm(B*vec3(30.,17.,30.))-.5)*.0042+(fbm(B*vec3(75.,48.,75.))-.5)*.0011;
float knit=sin(B.x*2100.)*sin(B.y*2100.+B.z*1200.);hgt+=fine*knit*.00012;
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
}else if(uP==4){rgh=.34;hgt=(vn(B*220.)-.5)*.00025;float bk=step(0.,B.z)*band(B.x,-.022,.022);float hole=step(0.,B.z)*band(abs(B.x),.015,.0225);col=mix(col,vec3(.62,.60,.55),bk*hole);mtl=bk*hole*.9;}
else if(uP==5){vec3 q=B-vec3(0.,1.702,.006);float an=atan(q.x,q.z),sm=abs(fract(an/1.0472+.5)-.5)*1.0472*length(q.xz);hgt=(fine*.0002*knit)-.0009*(1.-smoothstep(.0006,.0022,sm))*step(-.01,q.y);float br=step(.115,q.z)*step(q.y,-.002);col=mix(col,T,br);hgt+=br*.0004*sin(length(q.xz*vec2(1.,.62)-vec2(0.,.0))*1050.);
 vec2 t=vec2(.5+q.x/.075,(q.y-.012)/.052);if(q.z>.08&&uN.z>.5&&t.x>0.&&t.x<1.&&t.y>0.&&t.y<1.){vec4 l=texture2D(uNum,t);col=mix(col,l.rgb,l.a);hgt+=l.a*.0016;}}
else if(uP==6){col=mix(col,T,band(hem,.0,.02)*step(.6,ax));rgh=.6;}
col*=.93+.14*n;`,{uB:{value:C(b)},uC:{value:C(c)},uP:{value:part},uS:{value:style},uNum:{value:num?num.tex:none},uN:{value:new THREE.Vector3(num?num.back:0,num?num.front:0,num?1:0)}},
 {pars:'uniform vec3 uB,uC,uN;uniform int uP,uS;uniform sampler2D uNum;',light:'float nv=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);reflectedLight.indirectDiffuse*=1.+.55*nv;'})}   // the soft bright edge of cloth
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
export const steelMat=c=>hook(new THREE.MeshStandardMaterial({color:c||'#d7dbe0',roughness:.25,metalness:.9}),'bfs-steel','',{});
export const plainMat=(c,r=.6)=>hook(new THREE.MeshStandardMaterial({color:c,roughness:r}),'bfs-plain','',{});
export const visorMat=()=>new THREE.MeshPhysicalMaterial({color:'#dfeaf2',roughness:.04,metalness:0,transparent:true,opacity:.20,clearcoat:1,side:THREE.DoubleSide,depthWrite:false});
