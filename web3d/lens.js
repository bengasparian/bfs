// The camera of the 3D games at full quality, all of it in as few passes as it can be done (an ordinary laptop's chip spent two thirds of
// its time on these effects when each was a pass of its own):
//  - contact shade: the small dark places where things meet (a shoe on the floor, pads against a jersey, seats behind a row), from the
//    depth of the picture, worked out at half size and smoothed along surfaces
//  - glow round real highlights (lamps, glints, sun on chrome), spread through a chain of ever smaller pictures
//  - depth of field: what is well behind the play falls out of focus the way a long broadcast lens does it, bright lamps open into discs
//  - the grade: a little contrast and warmth, richer mid tones, darker corners, film grain too fine to notice, and the film curve
// The last three happen in one pass, straight to the screen. Everything before the film curve is in real light values.
import * as THREE from 'three';
const VS='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',IGN='float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}';
const mat=(f,u,x={})=>new THREE.ShaderMaterial({uniforms:u,vertexShader:VS,fragmentShader:f,depthTest:false,depthWrite:false,toneMapped:false,...x}),U=v=>({value:v}),V2=()=>U(new THREE.Vector2());
export class Lens{
 constructor(renderer,scene,camera,low,bloom=.3){Object.assign(this,{r:renderer,scene,camera,low,bloom,focus:0,on:{ao:1,dof:1,bloom:1},o:{ao:.72,blur:1,fall:.9,grade:[1,1,1],con:1.07,sat:1.08,vig:.2}});
  const hdr=(o={})=>{const t=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,format:'RGB',internalFormat:'R11F_G11F_B10F',depthBuffer:false,...o});t.texture.internalFormat='R11F_G11F_B10F';return t};   // (three small floats in 32 bits: half the memory traffic of the usual kind, and no difference to see)
  this.main=hdr({samples:low?2:4,depthBuffer:true});this.main.depthTexture=new THREE.DepthTexture(4,4,THREE.UnsignedIntType);
  const z=()=>new THREE.WebGLRenderTarget(4,4,{type:THREE.FloatType,format:THREE.RedFormat,depthBuffer:false,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter}),s=()=>new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,format:THREE.RGFormat,depthBuffer:false});
  this.z=z();this.a=s();this.b=s();this.mip=Array.from({length:5},()=>hdr());
  this.mZ=mat('varying vec2 vUv;uniform sampler2D t;uniform float near,far;void main(){float d=texture2D(t,vUv).x;gl_FragColor=vec4(near*far/(far-d*(far-near)),0.,0.,1.);}',{t:U(null),near:U(.1),far:U(100)});
  const N=low?7:10;this.mAO=mat(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px,tanv;${IGN}
   vec3 pAt(vec2 u){float z=texture2D(t,u).x;return vec3((u*2.-1.)*tanv*z,z);}
   void main(){vec3 p=pAt(vUv);if(p.z>60.){gl_FragColor=vec4(1.,p.z,0.,1.);return;}
    // the surface's own direction, from the nearer neighbour on each side (no halos at edges)
    vec3 r=pAt(vUv+vec2(px.x,0.))-p,l=p-pAt(vUv-vec2(px.x,0.)),t_=pAt(vUv+vec2(0.,px.y))-p,b=p-pAt(vUv-vec2(0.,px.y));
    vec3 dx=abs(r.z)<abs(l.z)?r:l,dy=abs(t_.z)<abs(b.z)?t_:b,n=normalize(cross(dy,dx));if(n.z>0.)n=-n;
    float R=.42,rs=clamp(R/(p.z*tanv.y*2.),px.y*2.,.12),a=ign(gl_FragCoord.xy)*6.2832,occ=0.;
    for(int i=0;i<${N};i++){float k=(float(i)+.5)/${N}.,an=a+float(i)*2.39996;vec2 o=vec2(cos(an)*px.x/px.y,sin(an))*rs*sqrt(k);
     vec3 q=pAt(vUv+o)-p;float d=length(q),c=dot(q/max(d,1e-4),n);occ+=max(0.,c-.12)*smoothstep(R*1.8,R*.25,d);}
    gl_FragColor=vec4(clamp(1.-occ*2.4/${N}.,0.,1.),p.z,0.,1.);}`,{t:U(null),px:V2(),tanv:V2()});
  this.mB=mat(`varying vec2 vUv;uniform sampler2D t;uniform vec2 d;void main(){vec2 c=texture2D(t,vUv).xy;float s=c.x,w=1.;for(int i=-3;i<=3;i++){if(i==0)continue;vec2 q=texture2D(t,vUv+d*float(i)).xy;float k=exp(-float(i*i)*.16)*step(abs(q.y-c.y),.05*c.y+.03);s+=q.x*k;w+=k;}gl_FragColor=vec4(s/w,c.y,0.,1.);}`,{t:U(null),d:V2()});
  // the glow: first only what is brighter than anything lit can be, then smaller and smaller, then back up, each size added to the next
  this.mD=mat(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float th;vec3 g(vec2 o){vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(40.));return th>0.?c*smoothstep(th,th*1.15,dot(c,vec3(.2126,.7152,.0722))):c;}void main(){gl_FragColor=vec4(g(vec2(0.))*.25+(g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.1875,1.);}`,{t:U(null),px:V2(),th:U(0)});
  this.mU=mat(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;void main(){vec3 c=texture2D(t,vUv).rgb*.25;c+=(texture2D(t,vUv+vec2(px.x,0.)).rgb+texture2D(t,vUv-vec2(px.x,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y)).rgb+texture2D(t,vUv-vec2(0.,px.y)).rgb)*.125;c+=(texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb)*.0625;gl_FragColor=vec4(c*.8,1.);}`,{t:U(null),px:V2()},{blending:THREE.AdditiveBlending,transparent:true});
  const M=low?8:20;this.mF=mat(`varying vec2 vUv;uniform sampler2D t,tz,ta,tg,td;uniform vec2 px;uniform float near,far,ao,foc,fall,maxR,con,sat,vig,time,glow;uniform vec3 grade;${IGN}
   #include <common>
   float coc(float z){return maxR*clamp((z-foc)/(foc*fall),0.,1.);}
   void main(){float z=near*far/(far-texture2D(td,vUv).x*(far-near)),c0=foc>0.&&maxR>0.?coc(z):0.;vec3 col=min(texture2D(t,vUv).rgb,vec3(7.));
    if(c0<=.6){vec3 W=vec3(.299,.587,.114);float m=sqrt(dot(col,W)),a=sqrt(min(dot(texture2D(t,vUv+px*vec2(-.5,-.5)).rgb,W),7.)),b=sqrt(min(dot(texture2D(t,vUv+px*vec2(.5,-.5)).rgb,W),7.)),d=sqrt(min(dot(texture2D(t,vUv+px*vec2(-.5,.5)).rgb,W),7.)),e=sqrt(min(dot(texture2D(t,vUv+px*vec2(.5,.5)).rgb,W),7.)),lo=min(m,min(min(a,b),min(d,e))),hi=max(m,max(max(a,b),max(d,e)));
     if(hi-lo>max(.035,hi*.11)){vec2 g=vec2(-((a+b)-(d+e)),(a+d)-(b+e));float r=max((a+b+d+e)*.03,.008);g=clamp(g/(min(abs(g.x),abs(g.y))+r),-6.,6.)*px;vec3 A=.5*(min(texture2D(t,vUv+g*-.1667).rgb,vec3(7.))+min(texture2D(t,vUv+g*.1667).rgb,vec3(7.))),D=A*.5+.25*(min(texture2D(t,vUv+g*-.5).rgb,vec3(7.))+min(texture2D(t,vUv+g*.5).rgb,vec3(7.)));float q=sqrt(dot(D,W));col=q<lo||q>hi?A:D;}}   // (one stray glint must not light up half the picture)
    if(c0>.6){vec3 s=col;float w=1.,a=ign(gl_FragCoord.xy)*6.2832;for(int i=0;i<${M};i++){float k=(float(i)+.5)/${M}.,an=a+float(i)*2.39996;vec2 u=vUv+vec2(cos(an),sin(an))*sqrt(k)*c0*px;
      float c1=coc(textureLod(tz,u,0.).x),g=smoothstep(0.,1.,c1-sqrt(k)*c0+1.);vec3 q=min(textureLod(t,u,0.).rgb,vec3(9.));float b=1.+dot(q,vec3(.08));s+=q*g*b;w+=g*b;}col=s/w;}
    if(ao>0.){float o=mix(1.,texture2D(ta,vUv).x,ao*(1.-smoothstep(25.,60.,z)));col*=mix(vec3(o),vec3(1.),clamp(dot(col,vec3(.33))-1.2,0.,1.));}
    float L=dot(col,vec3(.2126,.7152,.0722));col=mix(vec3(L),col,sat);col=pow(max(col,vec3(0.))/.1,vec3(con))*.1*grade;
    vec2 v=(vUv-.5)*vec2(1.1,1.);col*=1.-vig*smoothstep(.18,.62,dot(v,v)*1.6);if(glow>0.)col+=texture2D(tg,vUv).rgb*glow;
    col+=(ign(gl_FragCoord.xy+fract(time)*71.)-.5)*.012*(L+.03);gl_FragColor=vec4(max(col,vec3(0.)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,{t:U(null),tz:U(null),ta:U(null),tg:U(null),td:U(null),near:U(.1),far:U(100),px:V2(),ao:U(0),foc:U(0),fall:U(.9),maxR:U(0),grade:U(new THREE.Vector3(1,1,1)),con:U(1),sat:U(1),vig:U(0),time:U(0),glow:U(0)},{toneMapped:true});
  // one triangle that covers the screen
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,2,0,0,2],2));this.q=new THREE.Mesh(g,this.mF);this.q.frustumCulled=false;this.cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1)}
 all(){return [this.mZ,this.mAO,this.mB,this.mD,this.mU,this.mF]}
 setSize(w,h){w=Math.max(2,Math.round(w));h=Math.max(2,Math.round(h));if(w===this.w&&h===this.h)return;this.w=w;this.h=h;this.main.setSize(w,h);const c=Math.ceil(w/2),d=Math.ceil(h/2);this.z.setSize(c,d);this.a.setSize(c,d);this.b.setSize(c,d);this.mip.forEach((m,i)=>m.setSize(Math.max(2,w>>i+2),Math.max(2,h>>i+2)))}
 draw(m,t,clear=true){const r=this.r;this.q.material=m;r.setRenderTarget(t);r.autoClear=false;r.render(this.q,this.cam)}
 render(){const r=this.r,c=this.camera,O=this.o,on=this.on,ac=r.autoClear;r.setRenderTarget(this.main);r.autoClear=true;r.render(this.scene,c);
  const ty=Math.tan(c.fov*Math.PI/360)/c.zoom,u=this.mZ.uniforms;u.t.value=this.main.depthTexture;u.near.value=c.near;u.far.value=c.far;this.draw(this.mZ,this.z);
  if(on.ao&&O.ao>0){const A=this.mAO.uniforms,B=this.mB.uniforms;A.t.value=this.z.texture;A.px.value.set(1/this.z.width,1/this.z.height);A.tanv.value.set(ty*c.aspect,ty);this.draw(this.mAO,this.a);B.t.value=this.a.texture;B.d.value.set(1/this.z.width,0);this.draw(this.mB,this.b);B.t.value=this.b.texture;B.d.value.set(0,1/this.z.height);this.draw(this.mB,this.a)}
  if(on.bloom&&this.bloom>0){const D=this.mD.uniforms,P=this.mU.uniforms;let s=this.main;this.mip.forEach((m,i)=>{D.t.value=s.texture;D.px.value.set(1/s.width,1/s.height);D.th.value=i?0:5.2;this.draw(this.mD,m);s=m});for(let i=this.mip.length-1;i>0;i--){const m=this.mip[i];P.t.value=m.texture;P.px.value.set(1/m.width,1/m.height);this.draw(this.mU,this.mip[i-1])}}
  const F=this.mF.uniforms;F.t.value=this.main.texture;F.tz.value=this.z.texture;F.td.value=this.main.depthTexture;F.near.value=c.near;F.far.value=c.far;F.ta.value=this.a.texture;F.tg.value=this.mip[0].texture;F.px.value.set(1/this.w,1/this.h);F.ao.value=on.ao?O.ao:0;F.foc.value=this.focus;F.fall.value=O.fall;F.maxR.value=on.dof?O.blur*this.h*.0085:0;F.grade.value.set(...O.grade);F.con.value=O.con;F.sat.value=O.sat;F.vig.value=O.vig;F.time.value=performance.now()*.001%10;F.glow.value=on.bloom?this.bloom*.55:0;
  this.draw(this.mF,null);r.autoClear=ac}
 dispose(){[this.main,this.z,this.a,this.b,...this.mip].forEach(t=>t.dispose());this.main.depthTexture.dispose();this.all().forEach(m=>m.dispose());this.q.geometry.dispose()}}
