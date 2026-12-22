// What a sports broadcast (and a console sports game) puts on the screen: the score strip with the teams, the name under the player you
// control, a shot meter that curves beside the shooter, the reticle that breathes on the spot you aim at, the batter's plate coverage
// marker, and the read-out after a play. Everything here only draws; the games decide.
import * as THREE from 'three';
const E=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),cl=(x,a,b)=>Math.max(a,Math.min(b,x));
export function broadcast(S,ticks){const {ui,scene}=S,v=new THREE.Vector3();
 const px=p=>{v.copy(p).project(S.camera);return v.z>1?null:[(v.x+1)/2*ui.clientWidth,(1-v.y)/2*ui.clientHeight]};S.px=px;
 // the score strip. S.board({style:'nfl'|'nba'|'fc'|'nhl'|'mlb', t:[{n:'BFS',v:3,c:'#1d4ed8',k:[1,0]}...], c:['1ST & 10',['OWN 35','hi']]})
 // n: the name on the chip, v: the score, k: kicks taken (1 in, 0 missed) out of `of`; c: the cells after them
 S.board=o=>{const el=ui.querySelector('.a3bug');const h=(o.t||[]).map(t=>`<i class="tm" style="--c:${t.c||'#1d4ed8'}"><em>${E(t.n)}</em>${t.v!=null?`<strong>${E(t.v)}</strong>`:''}${t.k?`<u>${Array.from({length:Math.max(t.of||5,t.k.length)},(_,i)=>`<s class="${t.k[i]==null?'':t.k[i]?'in':'out'}"></s>`).join('')}</u>`:''}</i>`).join('')+(o.c||[]).filter(Boolean).map(c=>Array.isArray(c)?`<i class="cl ${c[1]}">${E(c[0])}</i>`:`<i class="cl">${E(c)}</i>`).join('');
  if(el._h!==h){const old=el._v;el._h=h;el.className='a3bug bd '+(o.style||'');el.innerHTML=h;const now=(o.t||[]).map(t=>t.v).join();if(old!=null&&old!==now)el.querySelectorAll('.tm strong').forEach((s,i)=>{if(old.split(',')[i]!==String(o.t[i].v))s.classList.add('up')});el._v=now}};
 // the name under his feet and a ring on the floor: S.tag(()=>feet or null, {n:'10 VALE', c:'#1d4ed8', e:()=>0..1 energy, ring:false})
 S.tag=(at,o)=>{const d=document.createElement('div');d.className='a3tag';d.style.setProperty('--c',o.c||'#38bdf8');d.innerHTML=`<b></b>${o.e?'<i><s></s></i>':''}`;ui.appendChild(d);let ring=null,nm=null;
  if(o.ring!==false){ring=new THREE.Mesh(new THREE.RingGeometry(.40,.47,48),new THREE.MeshBasicMaterial({color:o.c||'#38bdf8',transparent:true,opacity:.85,depthWrite:false}));ring.material.userData.lamp=1;ring.rotation.x=-Math.PI/2;ring.position.y=.02;ring.visible=false;scene.add(ring)}
  const T={o,off(){T.dead=1;d.remove();if(ring){scene.remove(ring);ring.geometry.dispose();ring.material.dispose()}},
   tick(){if(T.dead)return;const p=at(),q=p&&px(p),blocked=ui.querySelector('.a3intro,.bbcard');if(!q||blocked){d.style.opacity=0;if(ring)ring.visible=false;return}const n=typeof o.n==='function'?o.n():o.n;if(n!==nm){nm=n;d.querySelector('b').textContent=n}
    d.style.opacity=1;d.style.transform=`translate(${cl(q[0],50,ui.clientWidth-50).toFixed(1)}px,${Math.min(q[1]+9,ui.clientHeight-(ui.clientWidth>=900&&ui.clientHeight>520&&ui.querySelector('.a3bug.nfl')?86:24)).toFixed(1)}px) translateX(-50%)`;if(o.e)d.querySelector('s').style.width=(cl(o.e(),0,1)*100).toFixed(0)+'%';if(ring){ring.visible=true;ring.position.x=p.x;ring.position.z=p.z}}};
  ticks.push(T);return T};
 // the read-out after an action, in the corner: rows of [label, value, tier]. bar: -1..1, where the timing landed (0 is dead on)
 S.read=(rows,o={})=>{let d=ui.querySelector('.a3read');if(!d){d=document.createElement('div');d.className='a3read';ui.appendChild(d)}
  d.innerHTML=(o.title?`<h5>${E(o.title)}</h5>`:'')+(o.bar!=null?`<div class="bar" style="--g:${o.green??.22}"><i style="left:${(50+cl(o.bar,-1,1)*48).toFixed(1)}%"></i><span>${E(o.lo||'Early')}</span><span>${E(o.hi||'Late')}</span></div>`:'')+'<dl>'+rows.map(r=>`<dt>${E(r[0])}</dt><dd class="${r[2]||''}">${E(r[1])}</dd>`).join('')+'</dl>';d.classList.remove('show');void d.offsetWidth;d.classList.add('show');clearTimeout(d._t);d._t=setTimeout(()=>d.classList.remove('show'),o.ms||3200)};
 // the shot meter beside the shooter: a curve that fills from his waist to over his head. Same numbers as S.charge, drawn differently.
 // at(): [his feet, his head] in the world
 S.arc=(C,at)=>{const MX=1.15,d=document.createElement('div');d.className='a3arc';const P='M20 188 C 66 150 66 60 20 14';d.innerHTML=`<svg viewBox="0 0 70 202" aria-hidden="true"><path class="bk" d="${P}"/><path class="tr" d="${P}"/><g></g><path class="fl" pathLength="${MX}" d="${P}"/><path class="nd" pathLength="${MX}" d="${P}"/></svg>`;ui.appendChild(d);const g=d.querySelector('g'),fl=d.querySelector('.fl'),nd=d.querySelector('.nd');C.el.classList.add('hid');let last='';
  const z0=C.zones;C.zones=z=>{z0(z);const h=z.map(([a,b,k])=>`<path class="z ${k||'green'}" pathLength="${MX}" stroke-dasharray="${(b-a).toFixed(4)} 9" stroke-dashoffset="${(-a).toFixed(4)}" d="${P}"/>`).join('');if(h!==last){last=h;g.innerHTML=h}};
  const place=()=>{const [a,b]=at(),p=px(a),q=p&&[...p]&&px(b);if(!q)return;const pp=px(a),h=cl(Math.abs(pp[1]-q[1])*1.02,96,300);const W=h*.347;let x=q[0]+h*.17;if(x+W>ui.clientWidth-8)x=q[0]-h*.17-W;const fl_=x<q[0];d.style.height=h+'px';d.style.width=W+'px';d.style.transform=`translate(${x.toFixed(1)}px,${(Math.max(58,(pp[1]+q[1])/2-h/2)).toFixed(1)}px)${fl_?' scaleX(-1)':''}`};
  ticks.push({tick(){const on=C.on||C.lingers;d.classList.toggle('show',!!on);if(!on)return;place();const x=C.value;fl.setAttribute('stroke-dasharray',`${Math.max(.001,x).toFixed(4)} 9`);nd.setAttribute('stroke-dasharray','.022 9');nd.setAttribute('stroke-dashoffset',(-Math.max(0,x-.011)).toFixed(4))}});return C};
 // the reticle that breathes: it closes to nothing at the best moment to let go and opens again past it. get(): {p, u} u 1 = wide open, 0 = now
 S.reticle=(get,o={})=>{const mk=(a,b,c,op)=>{const m=new THREE.Mesh(new THREE.RingGeometry(a,b,56),new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:op,depthTest:false,side:THREE.DoubleSide}));m.material.userData.lamp=1;m.renderOrder=9;m.visible=false;scene.add(m);return m};const out=mk(.86,1,'#ffffff',.95),dot=mk(0,.05,'#ffffff',1);
  ticks.push({tick(){const q=get();out.visible=dot.visible=!!q;if(!q)return;const r=(o.r||.16)+cl(q.u,0,1)*(o.w||.62);out.scale.setScalar(r);out.position.copy(q.p);dot.position.copy(q.p);const c=q.u<(o.g||.12)?'#4ade80':q.u<.45?'#facc15':'#ffffff';out.material.color.set(c);dot.material.color.set(c)}})};
}
// the batter's marker: a small core where the ball flies off the bat, and four outer arcs for the part that still makes contact
export function pci(color='#facc15'){const g=new THREE.Group(),m=(o=.95)=>new THREE.MeshBasicMaterial({color,transparent:true,opacity:o,depthTest:false,side:THREE.DoubleSide});
 const add=(geo,o,sx=1,sy=1)=>{const q=new THREE.Mesh(geo,m(o));q.scale.set(sx,sy,1);q.renderOrder=9;q.material.userData.lamp=1;g.add(q);return q};
 for(let i=0;i<4;i++)add(new THREE.RingGeometry(.168,.182,20,1,Math.PI/2*i+.35,Math.PI/2-.7),.85,1.25,.82);
 add(new THREE.RingGeometry(.062,.074,36),.95,1.35,.9);add(new THREE.CircleGeometry(.010,16),1);
 g.material={color:{set:c=>g.children.forEach(q=>q.material.color.set(c))},set opacity(v){g.children.forEach(q=>q.material.opacity=v)}};return g}
