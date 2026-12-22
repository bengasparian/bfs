// Ways to play each arcade game. Classic is the one that counts for the leaderboards: the same for everybody, no upgrades. Career is
// twelve events with up to three stars each, three seasons of them, each harder; stars pay training points, which buy upgrades. The other
// modes are each game's own (sudden death, a bracket, a contest) plus a daily challenge that is the same for everybody that day.
// Upgrades count everywhere except Classic and the daily challenge. It is all kept on this device and never costs anything.
import {THREE,LEVELS,PAY,career,clamp,lvD,SND} from './core.js';
export const SEASONS=3,NEV=12,MAXUP=5,COST=[2,3,4,5,6];
const KEY=id=>'bfsm_'+id;
// what each level really changes, game by game (checked against the numbers in each game's own file)
const RAMP={ft:['Widest green window, whole shot line, no shot clock.','Shot clock on. The green is smaller and your aim drifts more.','Shorter shot line, a quicker clock, a green half as forgiving.','Very little line, heavy drift, about six seconds to shoot.','Half the green, the most drift, five seconds. As close as it gets.'],
 pk:['Shot path drawn, the widest perfect window, and the keeper at his slowest.','Path still drawn. The keeper gets quicker.','No shot path. The keeper reads your habits.','Smaller window, a keeper who covers most of the goal.','He reacts fastest, reaches furthest and remembers where you like to go.'],
 so:['Widest shot window, and a goalie who stays fooled when he bites on a fake.','A quicker goalie and a faster skate in.','He recovers sooner from a deke, so shoot quickly.','Quick side to side, and you come in faster.','He tracks the puck, covers more net and recovers almost at once.'],
 fg:['Flight path drawn, light wind, a wide middle on the needle.','Path still drawn, more wind, and a play clock.','No path. Read the ribbons yourself.','Strong wind and a fast needle.','The most wind, the smallest middle, eight seconds to kick.'],
 hr:['Fastballs you can time, a ring that shows when, and a big bat.','Every pitch called out as it leaves his hand. Faster arms.','No more calls: read the spin yourself.','Real big-league speed and more balls out of the zone.','The best arms, the smallest timing window. Take the bad ones.'],
 dr:['Open receivers light up and blocks hold a long time.','Coverage tightens, routes still drawn.','A play clock, quicker pressure, and the routes fade at the snap.','They disguise the coverage, hide the blitz and jump late throws.','Tightest coverage, fastest rush, corners who drive on the ball.']};
export function progress(id){let p=null;try{p=JSON.parse(localStorage.getItem(KEY(id)))}catch(e){}p=p&&typeof p==='object'&&!Array.isArray(p)?p:{};
 p.tp=clamp(Math.floor(+p.tp)||0,0,9999);p.up=p.up&&typeof p.up==='object'?p.up:{};p.st=Array.isArray(p.st)?p.st:[];p.best=p.best&&typeof p.best==='object'?p.best:{};p.day=p.day&&typeof p.day==='object'?p.day:{};return p}
const save=(id,p)=>{try{localStorage.setItem(KEY(id),JSON.stringify(p))}catch(e){}};
export const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
// the same numbers for the same words, on every device (the daily challenge)
export function seeded(s){let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return ()=>{h=h+0x6D2B79F5|0;let t=Math.imul(h^h>>>15,1|h);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
const star=(n,of=3)=>`<span class="m3st" aria-label="${n} of ${of} stars">${Array.from({length:of},(_,i)=>`<i class="${i<n?'on':''}">★</i>`).join('')}</span>`;
const stars=(p,se)=>(p.st[se]||[]).reduce((a,b)=>a+(b||0),0);
const open_=(p,se)=>se===0||(p.st[se-1]||[]).filter(x=>x>0).length>=NEV;
/* o: {id,sport,title,how,keys,touch, up:[{k,n,d}], events:[{n,d,g:[1 star,2 stars,3 stars],lv (0..1),...}], unit(score), modes:[{k,n,d,unit}], daily(rnd)=>event}
   cfg: {k,ev,se,lv} starts that right away (the next event, or the same one again).
   Gives back GM: {k, lv, D (difficulty 0..1), ev (the event or null), up(key) 0..5, rnd(), rand(a,b), finish(score,line)} */
export function choose(S,o,cfg,restart,done){const p=progress(o.id),C=career(o.id);if(window.__bfs3dMode&&!cfg)cfg=window.__bfs3dMode;
 const mk=(k,x={})=>{if(x.on)return net(x);const day=k==='daily',ev=k==='career'?o.events[x.ev]:day?o.daily(seeded(o.id+today())):null,se=x.se||0,lv=x.lv||1;const r=day?seeded(today()+o.id+'play'):Math.random;
  const G={k,lv,ev,se,i:x.ev||0,D:k==='career'?clamp(ev.lv+se*.22,0,1.15):day?ev.lv:lvD(lv),up:u=>k==='classic'||day?0:clamp(+p.up[u]||0,0,MAXUP),round(){},say(){},rnd:r,rand:(a,b)=>a+r()*(b-a)};
  S._first=k==='classic'&&!C.plays&&!window.__bfs3dAuto;S.mode=k;
  let ended_=0;G.finish=(sc,line)=>{if(ended_++)return;if(k==='classic'){S.stop();done(S.pay(lv,sc),line+S.record(o.id,lv,sc));return}ended(G,sc,line)};return G};
 // an online game: Classic scoring at the All-Star level for both players, no upgrades. Every round draws its numbers from the match's own
 // seed and the round's number, so both see the same wind, the same pitches, the same goalie, whatever happened in the rounds before
 function net(x){const on=x.on;let r=seeded(on.seed+'|start'),end=0;S._first=false;S.mode='online';on.mute&&on.mute(S);
  return {k:'classic',lv:3,ev:null,se:0,i:0,D:lvD(3),up:()=>0,on,rnd:()=>r(),rand:(a,b)=>a+r()*(b-a),round:n=>{r=seeded(on.seed+'|'+n)},say:v=>on.live(v),finish:(sc,line)=>{if(end++)return;S.stop();on.finish(sc,line)}}}
 const go=(k,x)=>restart({k,...x});
 function ended(G,sc,line){const q=progress(o.id);let got=0,tp=0,msg='',best=false,n=0;const m=(o.modes||[]).find(z=>z.k===G.k),unit=(G.ev&&G.ev.unit)||(m&&m.unit)||o.unit;
  if(G.ev){n=G.ev.g.filter(g=>sc>=g).length;S.starsWon=n}
  if(G.k==='career'){const row=q.st[G.se]=q.st[G.se]||[];const was=row[G.i]||0;got=Math.max(0,n-was);tp=got*2+(n?1:0);row[G.i]=Math.max(was,n);for(let i=0;i<NEV;i++)row[i]=row[i]||0}
  else if(G.k==='daily'){const t=today(),w=q.day.d===t?q.day.s:null;best=w==null||sc>w;tp=w==null?n:0;if(best)q.day={d:t,s:sc,n};msg=best?'':`Your best today: ${unit(w)}.`}
  else{const kb=G.k+'_'+G.lv,w=q.best[kb];best=w==null?sc>0:sc>w;if(best)q.best[kb]=sc;msg=best?(w==null?'First score on the board.':`New best. The old one was ${unit(w)}.`):`Your best: ${unit(w||0)}.`;tp=best?2:sc>0?1:0}
  q.tp+=tp;C.plays++;save(o.id,q);try{const c=career(o.id);c.plays++;localStorage.setItem('bfs3d_'+o.id,JSON.stringify(c))}catch(e){}
  const last=G.k==='career'&&G.i>=NEV-1,nxt=G.k==='career'&&n>0&&!last;const can=(o.up||[]).some(u=>(q.up[u.k]||0)<MAXUP&&q.tp>=COST[q.up[u.k]||0]);
  const seasonUp=G.k==='career'&&last&&n>0&&G.se<SEASONS-1&&open_(q,G.se+1);
  if(G.ev?n>0:best)SND.cheer(1);
  const next=G.ev?G.ev.g.find(g=>sc<g):null,d=panel(`<small>${G.k==='career'?`Season ${G.se+1} · Event ${G.i+1} of ${NEV}`:E(o.title)}</small><h3>${G.ev?E(G.ev.n||'Daily challenge'):E(m.n)}</h3>
   <div class="m3res">${G.ev?`<div class="m3big">${star(n)}</div>`:''}<b>${E(unit(sc))}</b><p>${line}</p>${next!=null?`<p class="m3nx">${n?'Next star':'To pass'}: ${E(unit(next))}</p>`:''}${msg?`<p>${E(msg)}</p>`:''}${tp?`<p class="m3tp">+${tp} training point${tp>1?'s':''} <span>(${q.tp} to spend)</span></p>`:''}</div>
   <div class="m3bt">${nxt?'<button class="a3go" type="button" data-m="next">Next event</button>':seasonUp?`<button class="a3go" type="button" data-m="season">Start season ${G.se+2}</button>`:'<button class="a3go" type="button" data-m="again">Play again</button>'}
   ${nxt||seasonUp?'<button type="button" class="m3b" data-m="again">Play it again</button>':''}${(o.up||[]).length&&G.k!=='daily'?`<button type="button" class="m3b${can?' hot':''}" data-m="menu">Upgrades${can?' ●':''}</button>`:''}${G.k==='daily'?'<button type="button" class="m3b" data-m="share">Share</button>':''}<button type="button" class="m3b" data-m="menu">${G.k==='daily'?'More ways to play':'Menu'}</button></div>`);
  d.onclick=e=>{const b=e.target.closest('[data-m]');if(!b)return;const a=b.dataset.m;e.stopPropagation();
   if(a==='next')go('career',{ev:G.i+1,se:G.se});else if(a==='season')go('career',{ev:0,se:G.se+1});else if(a==='again')go(G.k,{ev:G.i,se:G.se,lv:G.lv});
   else if(a==='menu')restart({menu:G.k==='daily'?'classic':G.k,se:G.se});
   else if(a==='share'){const t=`BFS ${o.title}, daily challenge ${today()}: ${unit(sc)} ${'⭐'.repeat(n)||'(no stars)'} https://bengasparian.github.io/bfs/#s/play`;const ok=()=>{b.textContent='Copied'};if(navigator.share&&S.touch)navigator.share({text:t}).catch(()=>{});else if(navigator.clipboard)navigator.clipboard.writeText(t).then(ok).catch(()=>{b.textContent=t});else b.textContent=t}}}
 function panel(h){S.ui.querySelectorAll('.a3intro').forEach(x=>x.remove());S.clock(0);S.tip('');const d=document.createElement('div');d.className='a3intro m3';d.innerHTML=`<div class="a3ibox m3box">${h}</div>`;S.ui.appendChild(d);return d}
 if(cfg&&cfg.k)return Promise.resolve(mk(cfg.k,cfg));
 if(window.__bfs3dAuto)return Promise.resolve(mk('classic',{lv:1}));
 return new Promise(res=>{const MODES=[{k:'classic',n:'Classic',d:'The leaderboard game: the same for everybody, no upgrades.'},...(o.events?[{k:'career',n:'Career',d:'Twelve events a season. Win stars, earn training points, get better.'}]:[]),...(o.modes||[]),...(o.daily?[{k:'daily',n:'Daily',d:'Everybody gets the same challenge today. No upgrades.'}]:[])];
  let k=(cfg&&cfg.menu)||p.last||'classic';if(!MODES.some(m=>m.k===k))k='classic';let lv=clamp(C.last||1,1,5),se=cfg&&cfg.se!=null?cfg.se:Math.max(0,[2,1,0].find(s=>open_(p,s)&&(s===0||(p.st[s]||[]).length))||0),ev=null,upOpen=false;
  const d=panel('');const box=d.firstChild;
  const lvLine=()=>(RAMP[o.ramp||o.id]||[])[lv-1]||'';
  const levels=m=>`<div class="a3lv" role="radiogroup" aria-label="Difficulty">${LEVELS.map((n,i)=>{const b=m==='classic'?C.best[i+1]:p.best[m+'_'+(i+1)],u=(MODES.find(z=>z.k===m)||{}).unit;return `<button type="button" data-lv="${i+1}" class="${i+1===lv?'on':''}"><b>${n}</b><i class="m3dots">${'<s></s>'.repeat(i+1)}</i><span>${b!=null?'Best '+(m==='classic'?b:E(u(b))):m==='classic'?Math.round(PAY[i]*100)+'% pay':'New'}</span></button>`}).join('')}</div><p class="m3lvd">${E(lvLine())}${m==='classic'&&lv<5?` <em>Pays ${Math.round(PAY[lv-1]*100)}% of your score.</em>`:m==='classic'?' <em>Pays your full score.</em>':''}</p>`;
  const ups=()=>(o.up||[]).length?`<details class="m3up"${upOpen||(o.up.some(u=>(p.up[u.k]||0)<MAXUP&&p.tp>=COST[p.up[u.k]||0])&&k==='career')?' open':''}><summary>Upgrades <em>${p.tp} training point${p.tp===1?'':'s'}</em></summary>${o.up.map(u=>{const l=p.up[u.k]||0,c=COST[l];return `<div class="m3u"><span><b>${E(u.n)}</b><small>${E(u.d)}</small></span><i class="m3pip" aria-label="Level ${l} of ${MAXUP}">${Array.from({length:MAXUP},(_,i)=>`<s class="${i<l?'on':''}"></s>`).join('')}</i><button type="button" data-up="${u.k}" ${l>=MAXUP||p.tp<c?'disabled':''}>${l>=MAXUP?'Max':c+' TP'}</button></div>`}).join('')}<p class="m3n">Upgrades count everywhere except Classic and the daily challenge, so the leaderboards stay fair.</p></details>`:'';
  const draw=()=>{const m=MODES.find(z=>z.k===k),row=p.st[se]||[];if(k==='career'){let mx=0;while(mx<NEV-1&&row[mx]>0)mx++;if(ev==null||ev>mx)ev=mx}
   let b='';
   if(k==='career'){const mx=(()=>{let i=0;while(i<NEV&&row[i]>0)i++;return i})(),x=o.events[ev];
    b=`<div class="m3se">${Array.from({length:SEASONS},(_,s)=>`<button type="button" data-se="${s}" class="${s===se?'on':''}" ${open_(p,s)?'':'disabled'}>Season ${s+1}<small>${open_(p,s)?stars(p,s)+'/36 ★':'Locked'}</small></button>`).join('')}</div>
     <div class="m3ev">${o.events.map((e_,i)=>`<button type="button" data-ev="${i}" class="${i===ev?'on':''}" ${i>mx?'disabled':''} aria-label="Event ${i+1}: ${E(e_.n)}"><b>${i+1}</b>${star(row[i]||0)}</button>`).join('')}</div>
     <div class="m3d"><b>${E(x.n)}</b><p>${E(x.d)}</p><small>★ ${E(o.unit(x.g[0]))} · ★★ ${E(o.unit(x.g[1]))} · ★★★ ${E(o.unit(x.g[2]))}</small></div>`}
   else if(k==='daily'){const x=o.daily(seeded(o.id+today()));const w=p.day.d===today()?p.day:null;b=`<div class="m3d"><b>${E(x.n)}</b><p>${E(x.d)}</p><small>★ ${E((x.unit||o.unit)(x.g[0]))} · ★★ ${E((x.unit||o.unit)(x.g[1]))} · ★★★ ${E((x.unit||o.unit)(x.g[2]))}</small>${w?`<p class="m3nx">Your best today: ${E((x.unit||o.unit)(w.s))} ${star(w.n||0)}</p>`:'<p class="m3nx">Not played yet today.</p>'}</div>`}
   else b=levels(k);
   const st0=box.parentNode?box.parentNode.scrollTop:0,note=z=>z.k==='career'?`${[0,1,2].reduce((a,s)=>a+stars(p,s),0)}/108 ★`:z.k==='daily'?(p.day.d===today()?'Played today':'New today'):z.k==='classic'?(Object.keys(C.best||{}).length?'Best '+Math.max(...Object.values(C.best)):'Leaderboard'):(()=>{const v=Object.keys(p.best).filter(x=>x.replace(/_\d$/,'')===z.k).map(x=>p.best[x]);return v.length?'Best '+E(z.unit(Math.max(...v))):'New'})();
   box.innerHTML=`<div class="m3l"><small>${E(o.sport)}</small><h3>${E(o.title)}</h3><div class="m3modes" role="radiogroup" aria-label="Way to play">${MODES.map(z=>`<button type="button" role="radio" aria-checked="${z.k===k}" data-k="${z.k}" class="${z.k===k?'on':''}"><b>${E(z.n)}</b><span>${note(z)}</span></button>`).join('')}</div><p class="m3dd">${E(m.d)}</p>
    <div class="a3r">${b}<div class="m3go"><button class="a3go" type="button">Play${k==='career'?` event ${ev+1}`:''}</button></div>${k!=='classic'&&k!=='daily'?ups():''}</div></div>
    <details class="m3how"${C.plays&&S.ui.clientWidth<900?'':' open'}><summary>How to play</summary><ul>${o.how.concat(m.how||[]).map(h=>`<li>${h}</li>`).join('')}${o.touch&&S.touch?`<li class="a3tb">${o.touch}</li>`:''}</ul>${o.keys&&!S.touch?`<div class="a3keys">${o.keys.map(([q,t])=>`<span>${q.split(' ').map(x=>`<kbd>${x}</kbd>`).join('')}<i>${t}</i></span>`).join('')}</div>`:''}</details>`;if(box.parentNode)box.parentNode.scrollTop=st0};
  draw();
  // the arrows walk the menu: left and right pick the level (or the event), up and down the way to play, Enter plays
  const kd=e=>{if(!d.isConnected){removeEventListener('keydown',kd,true);return}if(e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test((e.target||{}).tagName||''))return;const s={ArrowLeft:-1,ArrowRight:1}[e.key],w={ArrowUp:-1,ArrowDown:1}[e.key];if(!s&&!w)return;e.preventDefault();e.stopPropagation();
   if(w){const i=MODES.findIndex(m=>m.k===k);k=MODES[(i+w+MODES.length)%MODES.length].k;ev=null}else if(k==='career'){const row=p.st[se]||[];let mx=0;while(mx<NEV-1&&row[mx]>0)mx++;ev=clamp((ev||0)+s,0,mx)}else if(k!=='daily')lv=clamp(lv+s,1,5);draw();SND.tone(420,.03,.03)};
  addEventListener('keydown',kd,true);
  d.onclick=e=>{e.stopPropagation();const b=e.target.closest('button');if(!b||b.disabled)return;const D_=b.dataset;
   if(D_.k){k=D_.k;ev=null;draw()}else if(D_.lv){lv=+D_.lv;draw()}else if(D_.ev){ev=+D_.ev;draw()}else if(D_.se){se=+D_.se;ev=null;draw()}
   else if(D_.up){const u=D_.up,l=p.up[u]||0;if(l<MAXUP&&p.tp>=COST[l]){p.tp-=COST[l];p.up[u]=l+1;save(o.id,p);SND.tone(660,.08,.1);upOpen=true;draw()}}
   else if(b.classList.contains('a3go')){p.last=k;save(o.id,p);if(k==='classic'){try{const c=career(o.id);c.last=lv;localStorage.setItem('bfs3d_'+o.id,JSON.stringify(c))}catch(x){}}d.remove();SND.tone(520,.05,.05);res(mk(k,{lv,ev:ev||0,se}))}}})}
const E=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// a small strip under the score bar: the goal of this event, how far along you are
export function goalBar(S,G,o){if(!G.ev)return ()=>{};const el=document.createElement('div');el.className='m3goal';S.ui.appendChild(el);const u=G.ev.unit||o.unit;return v=>{const n=G.ev.g.filter(g=>v>=g).length,nx=G.ev.g.find(g=>v<g);el.innerHTML=star(n)+`<span>${nx!=null?`${E(u(nx))} for ${n?'the next star':'a star'}`:'All three stars'}</span>`}}
// rain and snow: a box of drops that follows the camera. wind: {x,z} in metres a second
export function weather(S,kind){if(kind!=='rain'&&kind!=='snow')return {tick(){}};const snow=kind==='snow',N=snow?1500:1500,B=[26,14,30],{scene,camera}=S;const pos=new Float32Array(N*(snow?3:6)),P=[];for(let i=0;i<N;i++)P.push([(Math.random()-.5)*B[0],Math.random()*B[1],(Math.random()-.5)*B[2],.7+Math.random()*.6]);
 const g=new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(pos,3));
 const tex=()=>{const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d'),r=x.createRadialGradient(16,16,0,16,16,16);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.5,'rgba(255,255,255,.7)');r.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=r;x.fillRect(0,0,32,32);return new THREE.CanvasTexture(c)};
 const m=snow?new THREE.Points(g,new THREE.PointsMaterial({color:'#f1f5f9',size:.11,map:tex(),transparent:true,opacity:.85,depthWrite:false})):new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:'#b9c7dc',transparent:true,opacity:.5,depthWrite:false}));m.frustumCulled=false;scene.add(m);
 return {mesh:m,tick(dt,w={x:0,z:0}){const fall=snow?1.5:9.5,cx=camera.position.x,cy=Math.max(0,camera.position.y-4),cz=camera.position.z-10,wrap=(v,b)=>((v%b)+b)%b;
  for(let i=0;i<N;i++){const q=P[i];q[1]-=fall*q[3]*dt;q[0]+=(w.x*(snow?.5:.35)+(snow?Math.sin(S.t*1.3+i)*.35:0))*dt;q[2]+=w.z*(snow?.5:.35)*dt;
   const x=cx-B[0]/2+wrap(q[0]-cx+B[0]/2,B[0]),y=cy+wrap(q[1]-cy,B[1]),z=cz-B[2]/2+wrap(q[2]-cz+B[2]/2,B[2]);
   if(snow)pos.set([x,y,z],i*3);else pos.set([x,y,z,x-w.x*.012,y+.42*q[3],z-w.z*.012],i*6)}
  g.attributes.position.needsUpdate=true}}}
// a cover of snow over a field: white where it lies, the grass showing through in patches and along the lines the crew has shoveled
export function snowCover(scene,w,d,z0,shovel=[]){const c=document.createElement('canvas');c.width=512;c.height=768;const x=c.getContext('2d');x.fillStyle='rgba(238,243,250,.86)';x.fillRect(0,0,512,768);
 x.globalCompositeOperation='destination-out';for(let i=0;i<900;i++){const r=4+Math.random()*26;const g=x.createRadialGradient(0,0,0,0,0,r);g.addColorStop(0,`rgba(0,0,0,${.05+Math.random()*.22})`);g.addColorStop(1,'rgba(0,0,0,0)');x.save();x.translate(Math.random()*512,Math.random()*768);x.fillStyle=g;x.fillRect(-r,-r,2*r,2*r);x.restore()}
 for(const [a,b,e,f] of shovel){x.fillStyle='rgba(0,0,0,.8)';x.fillRect((a+w/2)/w*512,(b-z0)/d*768,(e-a)/w*512,(f-b)/d*768)}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshStandardMaterial({map:t,transparent:true,roughness:.95,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));m.rotation.x=-Math.PI/2;m.position.set(0,.012,z0+d/2);m.receiveShadow=true;scene.add(m);return m}
