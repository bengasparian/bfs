// The camera's lens, added to every frame of the 3D games at full quality:
//  - contact shade: the small dark places where things meet (a shoe on the floor, pads against a jersey, seats behind a row), from the
//    depth of the picture, worked out at half size and smoothed along surfaces
//  - depth of field: what is well behind the play falls out of focus the way a long broadcast lens does it, bright lamps open into discs
//  - the grade: a little contrast and warmth, richer mid tones, darker corners, and film grain too fine to notice
// Everything happens before the tone mapping, in real light values.
import * as THREE from 'three';
import {Pass,FullScreenQuad} from '../vendor/three/examples/jsm/postprocessing/Pass.js';
const VS='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const COMMON=`varying vec2 vUv;uniform sampler2D tDepth;uniform float near,far;uniform vec2 px;uniform vec2 tanv;
 float zAt(vec2 u){float d=texture2D(tDepth,u).x;return near*far/(far-d*(far-near));}
 vec3 pAt(vec2 u){float z=zAt(u);return vec3((u*2.-1.)*tanv*z,z);}
 float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;
export class Lens extends Pass{
 constructor(camera,low){super();this.camera=camera;this.low=low;this.needsSwap=true;this.focus=0;this.on={ao:1,dof:1};this.o={ao:.72,blur:1,fall:.9,grade:[1,1,1],con:1.07,sat:1.08,vig:.2};
  this.half=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,depthBuffer:false});this.half2=this.half.clone();
  const u=x=>({tDepth:{value:null},near:{value:.1},far:{value:100},px:{value:new THREE.Vector2()},tanv:{value:new THREE.Vector2()},...x});
  this.mAO=new THREE.ShaderMaterial({uniforms:u({}),vertexShader:VS,depthTest:false,depthWrite:false,fragmentShader:COMMON+`
   void main(){vec3 p=pAt(vUv);if(p.z>70.){gl_FragColor=vec4(1.,p.z,0.,1.);return;}
    // the surface's own direction, from the nearer neighbour on each side (no halos at edges)
    vec3 r=pAt(vUv+vec2(px.x,0.))-p,l=p-pAt(vUv-vec2(px.x,0.)),t=pAt(vUv+vec2(0.,px.y))-p,b=p-pAt(vUv-vec2(0.,px.y));
    vec3 dx=abs(r.z)<abs(l.z)?r:l,dy=abs(t.z)<abs(b.z)?t:b,n=normalize(cross(dy,dx));if(n.z>0.)n=-n;
    float R=.42,rs=R/(p.z*tanv.y*2.),a=ign(gl_FragCoord.xy)*6.2832,occ=0.;rs=clamp(rs,px.y*3.,.16);
    for(int i=0;i<${low?8:14};i++){float k=(float(i)+.5)/${low?'8.':'14.'},an=a+float(i)*2.39996;vec2 o=vec2(cos(an)*px.x/px.y,sin(an))*rs*sqrt(k);
     vec3 q=pAt(vUv+o)-p;float d=length(q),c=dot(q/max(d,1e-4),n);occ+=max(0.,c-.12)*smoothstep(R*1.8,R*.25,d);}
    gl_FragColor=vec4(clamp(1.-occ*2.4/${low?'8.':'14.'},0.,1.),p.z,0.,1.);}`});
  this.mB=new THREE.ShaderMaterial({uniforms:{t:{value:null},d:{value:new THREE.Vector2()}},vertexShader:VS,depthTest:false,depthWrite:false,fragmentShader:`varying vec2 vUv;uniform sampler2D t;uniform vec2 d;
   void main(){vec4 c=texture2D(t,vUv);float s=c.x,w=1.;for(int i=-3;i<=3;i++){if(i==0)continue;vec4 q=texture2D(t,vUv+d*float(i));float k=exp(-float(i*i)*.16)*step(abs(q.y-c.y),.05*c.y+.03);s+=q.x*k;w+=k;}gl_FragColor=vec4(s/w,c.y,0.,1.);}`});
  this.mF=new THREE.ShaderMaterial({uniforms:u({tDiffuse:{value:null},tAO:{value:null},ao:{value:.9},foc:{value:0},fall:{value:.9},maxR:{value:0},grade:{value:new THREE.Vector3(1,1,1)},con:{value:1},sat:{value:1},vig:{value:0},time:{value:0}}),vertexShader:VS,depthTest:false,depthWrite:false,fragmentShader:COMMON+`
   uniform sampler2D tDiffuse,tAO;uniform float ao,foc,fall,maxR,con,sat,vig,time;uniform vec3 grade;
   float coc(float z){return foc<=0.?0.:maxR*clamp((z-foc)/(foc*fall),0.,1.);}
   void main(){float z=zAt(vUv),c0=coc(z);vec3 col=min(texture2D(tDiffuse,vUv).rgb,vec3(7.));   // (one stray glint must not light up half the picture)
    if(c0>.6){vec3 s=col;float w=1.;float a=ign(gl_FragCoord.xy)*6.2832;for(int i=0;i<${low?10:26};i++){float k=(float(i)+.5)/${low?'10.':'26.'};float an=a+float(i)*2.39996;vec2 u=vUv+vec2(cos(an),sin(an))*sqrt(k)*c0*px;
      float c1=coc(zAt(u));float g=smoothstep(0.,1.,c1-sqrt(k)*c0+1.);vec3 q=min(texture2D(tDiffuse,u).rgb,vec3(9.));float b=1.+dot(q,vec3(.08));s+=q*g*b;w+=g*b;}col=s/w;}
    float o=mix(1.,texture2D(tAO,vUv).x,ao*(1.-smoothstep(25.,60.,z)));col*=mix(vec3(o),vec3(1.),clamp(dot(col,vec3(.33))-1.2,0.,1.));
    float L=dot(col,vec3(.2126,.7152,.0722));col=mix(vec3(L),col,sat);col=pow(max(col,vec3(0.))/.1,vec3(con))*.1*grade;
    vec2 v=(vUv-.5)*vec2(1.1,1.);col*=1.-vig*smoothstep(.18,.62,dot(v,v)*1.6);
    col+=(ign(gl_FragCoord.xy+fract(time)*71.)-.5)*.012*(L+.03);gl_FragColor=vec4(max(col,vec3(0.)),1.);}`});
  this.q=new FullScreenQuad(null)}
 setSize(w,h){this.w=w;this.h=h;this.half.setSize(Math.ceil(w/2),Math.ceil(h/2));this.half2.setSize(Math.ceil(w/2),Math.ceil(h/2))}
 render(r,write,read){const c=this.camera,O=this.o,ty=Math.tan(c.fov*Math.PI/360)/c.zoom,set=(m,k)=>{const U=m.uniforms;U.tDepth.value=read.depthTexture;U.near.value=c.near;U.far.value=c.far;U.px.value.set(k/this.w,k/this.h);U.tanv.value.set(ty*c.aspect,ty)};
  const draw=(m,t)=>{this.q.material=m;r.setRenderTarget(t);this.q.render(r)};
  if(O.ao>0&&this.on.ao){set(this.mAO,2);draw(this.mAO,this.half);this.mB.uniforms.t.value=this.half.texture;this.mB.uniforms.d.value.set(2/this.w,0);draw(this.mB,this.half2);this.mB.uniforms.t.value=this.half2.texture;this.mB.uniforms.d.value.set(0,2/this.h);draw(this.mB,this.half)}
  set(this.mF,1);const U=this.mF.uniforms;U.tDiffuse.value=read.texture;U.tAO.value=this.half.texture;U.ao.value=this.on.ao?O.ao:0;U.foc.value=this.focus;U.fall.value=O.fall;U.maxR.value=this.on.dof?O.blur*this.h*.0085:0;U.grade.value.set(...O.grade);U.con.value=O.con;U.sat.value=O.sat;U.vig.value=O.vig;U.time.value=performance.now()*.001%10;
  draw(this.mF,this.renderToScreen?null:write)}
 dispose(){this.half.dispose();this.half2.dispose();[this.mAO,this.mB,this.mF].forEach(m=>m.dispose());this.q.dispose()}}
