// What a catcher wears over his uniform: a padded chest protector and shin guards with a knee cap. Each is laid on his own shirt or trousers (it
// is the same surface, a couple of centimetres further out and thinning to nothing at its edge), so it bends with him and never comes off him.
import * as THREE from 'three';
const SHAPE={
 // the resting man is 1.80 m tall and stands with his arms out: r is where a point of the cloth lies on him
 shirt:`float ax=abs(r.x),e=min(min(.168-ax-.050*smoothstep(1.32,1.46,r.y),r.y-1.045),1.475-r.y-.55*max(0.,.075-ax));e=min(e,(r.z+.012)*1.6);float gr=abs(fract((r.y-1.02)/.052)-.5)*2.,gv=smoothstep(.0,.010,abs(ax-.062));h=.030*smoothstep(.0,.030,e)*(.55+.45*smoothstep(.0,.32,1.-gr))*(.72+.28*gv);`,
 pants:`float ax=abs(r.x),cx=ax-.105,e=min(min(r.y-.115,.600-r.y),(r.z+.012-abs(cx)*.35)*1.6);float k=smoothstep(.075,.0,abs(r.y-.525)),gr=smoothstep(.0,.007,abs(r.y-.452))*smoothstep(.0,.007,abs(r.y-.592)),gv=smoothstep(.0,.006,abs(abs(cx)-.022));h=(.016+.012*k)*smoothstep(.0,.022,e)*(.35+.65*gr)*(.75+.25*max(gv,k));`};
const mat=(part,color)=>{const m=new THREE.MeshPhysicalMaterial({color,roughness:part==='shirt'?.62:.38,clearcoat:part==='shirt'?0:.4,side:THREE.DoubleSide});
 m.customProgramCacheKey=()=>'bfs-guard-'+part;const F=`void guard(vec3 r,out float h){h=0.;${SHAPE[part]}if(e<0.)h=-1.;}`;
 m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>\nattribute vec3 _rest;varying vec3 vR;varying float vH;\n${F}`).replace('#include <begin_vertex>','#include <begin_vertex>\nvR=_rest;guard(_rest,vH);transformed+=normal*(max(vH,0.)+.0015);');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\nvarying vec3 vR;varying float vH;\n${F}`).replace('#include <color_fragment>','float gh;guard(vR,gh);if(gh<0.)discard;diffuseColor.rgb*=.45+.55*smoothstep(.004,.020,gh);')};return m};
export function guards(a,color){if(a.guard)return a.guard;const L=[];for(const n of ['shirt','pants']){const p=a.parts[n];if(!p||!p.isSkinnedMesh||!p.geometry.attributes._rest)continue;const m=new THREE.SkinnedMesh(p.geometry,mat(n,color));m.name='guard';m.position.copy(p.position);m.quaternion.copy(p.quaternion);m.scale.copy(p.scale);p.parent.add(m);m.bind(p.skeleton,p.bindMatrix);m.frustumCulled=p.frustumCulled;m.castShadow=false;m.receiveShadow=true;m.material.userData.envMul=4;L.push(m)}
 a.guard=L;a.guardColor=c=>{for(const m of L)m.material.color.set(c)};return L}
