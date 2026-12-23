// The locker room: your player for each sport, turning on a stand under the lights while you change him. Look, skills and career in one place.
import {THREE,stage,forget,myMan,floorMat,canvasTex,noise,setPose,clamp,lerp,rand,SND} from './core.js';
import * as ME from './me.js';
import * as BK from './book.js';
const E=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const POSE={boxing:{Spine:[.05,1,.16],hR:[-.12,1.44,.30],hL:[.10,1.46,.42],eR:[-.7,-1,.1],eL:[.7,-1,.1],gR:1,gL:1,RightUpLeg:[-.20,-1,-.10],RightLeg:[-.02,-1,-.22],LeftUpLeg:[.16,-1,.24],LeftLeg:[0,-1,-.16]}};
const SHOW={basketball:['jumper',-.66,1.1],football:['throw1',-.9,1.0],soccer:['laces',-.9,1.0],baseball:['swing',-.7,1.1],boxing:['cross',-.35,.7]};
export async function start(el,done,hud,cfg={}){let sp=ME.SPORTS[cfg.sport]?cfg.sport:'basketball',tab=cfg.tab||'look',m=ME.read(sp),man=null,job=0,yaw=.35,drag=null,spinT=0,showT=0;
 const S=await stage(el,{bg:'#070b16',bloom:.3,exposure:.78,fov:30,hfov:22,envI:.6,env:'arena',ground:'#2a3040',lens:{fall:.3,con:1.05}});const {scene,camera}=S;const mir=S.mirror();
 const flT=canvasTex(512,512,(c,w,h)=>{c.fillStyle='#262c3a';c.fillRect(0,0,w,h);noise(c,w,h,.10,9000,'8,10,18')}),fl=new THREE.Mesh(new THREE.CircleGeometry(7,64),floorMat(flT,'wood',mir));fl.rotation.x=-Math.PI/2;fl.receiveShadow=true;scene.add(fl);mir.hide.push(fl);
 const ring=new THREE.Mesh(new THREE.RingGeometry(.86,.90,72),new THREE.MeshBasicMaterial({color:'#ff4fd8',transparent:true,opacity:.9}));ring.rotation.x=-Math.PI/2;ring.position.y=.004;scene.add(ring);
 // lockers behind him
 const lk=canvasTex(1024,512,(c,w,h)=>{c.fillStyle='#141a28';c.fillRect(0,0,w,h);for(let i=0;i<8;i++){const x=i*128;const g=c.createLinearGradient(x,0,x+128,0);g.addColorStop(0,'#1b2335');g.addColorStop(.5,'#26304a');g.addColorStop(1,'#1a2133');c.fillStyle=g;c.fillRect(x+4,10,120,h-20);c.fillStyle='#0c111d';for(let k=0;k<5;k++)c.fillRect(x+34,46+k*14,60,5);c.fillStyle='#8791a5';c.fillRect(x+104,h*.5,7,34)}noise(c,w,h,.06,12000,'0,0,0')});
 const wall=new THREE.Mesh(new THREE.CylinderGeometry(5.6,5.6,3.2,48,1,true,Math.PI*.55,Math.PI*.9),new THREE.MeshStandardMaterial({map:lk,roughness:.5,metalness:.35,side:THREE.BackSide}));lk.wrapS=THREE.RepeatWrapping;lk.repeat.set(3,1);wall.position.y=1.6;scene.add(wall);
 scene.add(new THREE.HemisphereLight('#c7d3ff','#1a1512',.35));const key=new THREE.SpotLight('#fff3e0',36,14,.5,.6,1.5);key.position.set(2.4,4.6,3.6);key.target.position.set(0,1,0);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0003;key.shadow.radius=5;scene.add(key,key.target);
 const rim=new THREE.SpotLight('#9db8ff',42,14,.6,.7,1.5);rim.position.set(-3,4.2,-3);rim.target.position.set(0,1.1,0);scene.add(rim,rim.target);const fill=new THREE.SpotLight('#ffd9f0',14,14,.7,.8,1.5);fill.position.set(-3.6,2.4,3.2);fill.target.position.set(0,1.1,0);scene.add(fill,fill.target);
 const build=async()=>{const my=++job,a=await myMan(sp);if(my!==job||!S.alive){forget(a);return}if(man){const old=man;scene.remove(old.obj);S.after(()=>forget(old),900)}man=a;a.look=null;a.obj.rotation.y=yaw;scene.add(a.obj);a.play('idle');stand()};
 const stand=()=>{if(!man)return;setPose(man,POSE[sp]||{},POSE[sp]?1:0);man.rate=9};
 let bt=0;const later=()=>{clearTimeout(bt);bt=setTimeout(build,140)};
 // ---------------------------------------------------------------- the panel
 const P=document.createElement('div');P.className='lkp';S.ui.appendChild(P);S.ui.classList.add('lkui');for(const e of ['pointerdown','pointermove','pointerup','click','wheel','touchmove'])P.addEventListener(e,x=>x.stopPropagation());
 const seg=(k,L,v)=>`<div class="lkseg" role="radiogroup">${L.map(([x,n])=>`<button type="button" role="radio" aria-checked="${x===v}" class="${x===v?'on':''}" data-set="${k}" data-v="${E(x)}">${E(n)}</button>`).join('')}</div>`;
 const sw=(k,L,v)=>`<div class="lksw" role="radiogroup">${L.map(([x,c,n])=>`<button type="button" role="radio" aria-checked="${x===v}" aria-label="${E(n)}" title="${E(n)}" class="${x===v?'on':''}" data-set="${k}" data-v="${E(x)}" style="--c:${c}"></button>`).join('')}</div>`;
 const TONE=['#5b3a28','#7b5038','#9a6a4a','#b98660','#cf9f7c','#dcb092','#d3a47e'];
 const lookTab=()=>{const X=ME.SPORTS[sp],nm=sp==='boxing';return `<div class="lk2"><label>Name<input data-in="n" maxlength="14" autocomplete="off" spellcheck="false" placeholder="BFS" value="${E(m.n)}"></label>${nm?'':`<label>Number<input data-in="num" inputmode="numeric" maxlength="2" value="${m.num}"></label>`}</div>
  <h5>${nm?'Trunks':'Your colors'}</h5>${sw('c',ME.COLORS.map((c,i)=>[i,`linear-gradient(135deg,${c[0]} 58%,${c[1]} 58%)`,c[2]]),m.c)}
  <h5>Skin</h5>${sw('tone',TONE.map((c,i)=>[i,c,'Skin tone '+(i+1)]),m.tone)}
  <h5>Hair</h5>${seg('hair',ME.HAIR.map((n,i)=>[i,n]),m.hair)}${m.hair?sw('hc',ME.HCOL.map(([c,n],i)=>[i,c,n]),m.hc):''}
  <h5>Beard</h5>${seg('beard',ME.BEARD.map((n,i)=>[i,n]),m.beard)}
  <h5>Face</h5>${seg('face',Array.from({length:ME.FACES},(_,i)=>[i,String(i+1)]),m.face)}
  <h5>Build</h5>${seg('build',ME.BUILD.map(([n],i)=>[i,n]),m.build)}
  <h5>Height <b id="lkh">${ME.feet(m.h)}</b></h5><input type="range" data-in="h" min="${X.h[0]}" max="${X.h[1]}" step="0.0254" value="${m.h}" aria-label="Height">
  ${Object.entries(X.gear).map(([k,[n,L]])=>`<h5>${E(n)}</h5>${L.every(([v])=>/^#/.test(v)||v==='team')?sw('g.'+k,L.map(([v,t])=>[v,v==='team'?ME.COLORS[m.c][0]:v,t]),m.g[k]??L[0][0]):seg('g.'+k,L,m.g[k]??L[0][0])}`).join('')}
  <p class="m3n">Looks are only looks: height and build never change how you play. In a season you wear your club's colors.</p>`};
 const draw=keep=>{const y=P.querySelector('.lkb')?.scrollTop||0;P.innerHTML=`<div class="lksp" role="tablist" aria-label="Sport">${Object.entries(ME.SPORTS).map(([k,x])=>`<button type="button" role="tab" aria-selected="${k===sp}" class="${k===sp?'on':''}" data-sp="${k}">${x.n}</button>`).join('')}</div>
  <div class="lkt" role="tablist">${[['look','Look'],['skills','Skills'],['career','Career']].map(([k,n])=>`<button type="button" role="tab" aria-selected="${k===tab}" class="${k===tab?'on':''}" data-tab="${k}">${n}</button>`).join('')}</div>
  <div class="lkb">${tab==='look'?lookTab():tab==='skills'?BK.skills(sp):BK.sheet(sp)}</div><div class="lkf">${SHOW[sp]?'<button type="button" class="m3b" data-act="show">Watch a move</button>':''}<button type="button" class="a3go" data-act="done">${cfg.back?'Back to the game':'Done'}</button></div>`;if(keep)P.querySelector('.lkb').scrollTop=y;const on=P.querySelector('.lksp .on');if(on)on.parentNode.scrollLeft=on.offsetLeft-60};
 const put=(k,v)=>{if(k.startsWith('g.')){const L=ME.SPORTS[sp].gear[k.slice(2)][1],x=L.find(([a])=>String(a)===v);m.g={...m.g,[k.slice(2)]:x?x[0]:L[0][0]}}else m[k]=+v;ME.write(sp,m);SND.tone(520,.03,.03);later();draw(true)};
 P.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;const D=b.dataset;if(D.sp){sp=D.sp;m=ME.read(sp);build();draw()}else if(D.tab){tab=D.tab;draw()}else if(D.set)put(D.set,D.v);else if(D.train){const [g,k]=D.train.split(':');if(ME.train(g,k)){SND.tone(660,.08,.1);draw(true)}}
  else if(D.act==='show'&&man){const [n,at,end]=SHOW[sp];man.obj.rotation.y=yaw;setPose(man,{},0);man.move(n,{at,rate:1,root:0,end,fade:.2});showT=S.t+(end-at)+.2}else if(D.act==='done'){S.stop();cfg.back?cfg.back():done(0,'')}});
 P.addEventListener('input',e=>{const k=e.target.dataset.in;if(!k)return;if(k==='n'){m.n=e.target.value.replace(/[^\p{L}\p{N} .'-]/gu,'').slice(0,14)}else if(k==='num'){m.num=clamp(parseInt(e.target.value.replace(/\D/g,''),10)||0,0,99)}else{m.h=+e.target.value;P.querySelector('#lkh').textContent=ME.feet(m.h)}ME.write(sp,m);later()});
 P.addEventListener('keydown',e=>e.stopPropagation());
 // drag him round to see the back
 const cv=S.renderer.domElement;cv.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:yaw};try{cv.setPointerCapture(e.pointerId)}catch(x){}});cv.addEventListener('pointermove',e=>{if(drag){yaw=drag.y+(e.clientX-drag.x)*.012;spinT=S.t+4}});const up=()=>drag=null;cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
 draw();await build();hud&&hud('');
 const look=new THREE.Vector3();S.focus=()=>4.4;
 S.onFrame=(dt,t)=>{if(!man)return;if(!drag&&t>spinT&&t>showT)yaw+=dt*.28;if(showT&&t>showT){showT=0;man.settle?man.settle(.4):0;stand()}man.obj.position.set(0,0,0);man.obj.rotation.y=lerp(man.obj.rotation.y,yaw,1-Math.exp(-dt*12));man.update(dt);
  // he stands in the part of the screen the panel leaves free
  const w=S.ui.clientWidth,h=S.ui.clientHeight,wide=w>=720||w>h,H=(m.h||1.85);const D=wide?5.0:6.6;camera.position.set(0,1.25,D);camera.lookAt(look.set(0,wide?H*.5+.02:H*.5-.0,0));const pw=P.offsetWidth,ph=P.offsetHeight;if(wide)camera.setViewOffset(w,h,pw/2,0,w,h);else camera.setViewOffset(w,h,0,ph/2-(8),w,h)};
 S.lockerDraw=draw;S.state=()=>({sp,tab,m,ready:!!man});return S}
