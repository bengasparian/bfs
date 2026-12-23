/* BFS Play online: friends, Quick Match, game codes, challenges and the online rating.
   A game between two members is one database record (matches/{code}): who plays, both sides' scores and moves, and nothing anybody
   typed (reactions are numbers), so there is no way to talk to a stranger. Each player writes only their own side; the result and
   both ratings are written in one step that the database rules check against the scores (firestore.rules, tests/rules.py).
   Three kinds of game: races (both get the very same challenge, drawn from the match's seed, and see each other's score), duels you
   set up for each other (the pitches they have to hit, the defense they have to beat), and penalties, where you keep goal
   against each other's kicks. Loaded after bfs_play.js. Until the owner publishes the rules, the page says so and nothing breaks. */
(()=>{
const B=BFS,E=esc,st=B.st,$=id=>document.getElementById(id),P=window.BFSPLAY;if(!P)return;
const {G,upd,un}=P,uid=()=>ACC.user&&ACC.user.uid,me=()=>PROF.me&&PROF.me.username,ready=()=>!!(MEMBERS()&&uid()&&me());
const LS=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k));localStorage.setItem(k,JSON.stringify(v))}catch(e){return null}};
// what each online game is, in a line (kind: race, duel = you set something up for each other, live = both must be there)
const ON={
 bx:{kind:'live',t:'Title fight',d:'Three rounds against each other, live. If your two devices can\'t be joined directly, you both fight the same man and the better fight wins.',max:200},
 pk:{kind:'live',t:'Head to head',d:'You both kick, then you both keep goal against each other\'s shot. Five rounds, then sudden death.',max:12},
 hr:{kind:'duel',t:'Pitch and hit',d:'Pick the eight pitches they have to hit. They pick yours. Most points wins.',set:'pitches'},
 dr:{kind:'duel',t:'Call the defense',d:'Choose the coverages they have to beat on three drives, then beat theirs.',set:'calls'},
 ft:{kind:'race',t:'Race',d:'The same ten spots for both of you, with their score ticking next to yours.'},
 fg:{kind:'race',t:'Race',d:'The same eight kicks in the same wind.'},
 so:{kind:'race',t:'Race',d:'Five breakaways each against the same goalie.'},
 tr:{kind:'race',t:'Race',d:'The same ten questions, 90 seconds.'}};
const MOD={bx:'boxing',pk:'penalty',hr:'derby',dr:'football',ft:'hoops',fg:'fieldgoal',so:'shootout'};
const EMO=['Good luck','Nice one','Wow','So close','Oops','Good game'],EMI=['🤝','👏','🤯','😬','🙈','🏆'];
const IC={bx:'box',pk:'soccer',hr:'mlb',dr:'nfl',ft:'nba',fg:'nfl',so:'nhl',tr:'all'};
const ico=g=>`<svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON[IC[g]]||B.ICON.all}</svg>`;

// ------------------------------------------------------------------ the database
const val=v=>({stringValue:String(v)}),q1=(coll,f,op,v,n=30)=>rq({from:[{collectionId:coll}],where:{fieldFilter:{field:{fieldPath:f},op,value:val(v)}},limit:n});
const dj=j=>j&&j.fields?Object.assign(Object.fromEntries(Object.entries(j.fields).map(([k,v])=>[k,un(v)])),{_id:j.name.split('/').pop()}):null;
const key=()=>encodeURIComponent(FBC.apiKey);
async function rq(sq){const j=await fsFetch(`${FSB()}:runQuery?key=${key()}`,{method:'POST',body:JSON.stringify({structuredQuery:sq})},true);return (j||[]).filter(x=>x.document).map(x=>dj(x.document))}
async function rd(p){try{return dj(await fsFetch(`${FSB()}/${p}?key=${key()}`,{method:'GET'},true))}catch(e){if(/NOT_FOUND|HTTP_404/.test(e.message))return null;throw e}}
const mk=(p,o,now)=>Object.assign(upd(p,o,null,now),{currentDocument:{exists:false}});
const pairId=(a,b)=>a<b?a+'_'+b:b+'_'+a,T=v=>v?new Date(v).getTime():0;
const O={live:null,rec:null,fr:[],mt:[],open:[],top:[],t:0,skew:0};
// are the online rules published? (a read they allow for everybody)
async function live(){if(O.live!==null)return O.live;if(!MEMBERS())return O.live=false;
 try{const j=await fsFetch(`${FSB()}:runQuery?key=${key()}`,{method:'POST',body:JSON.stringify({structuredQuery:{from:[{collectionId:'online'}],limit:1}})});if(j&&j[0]&&j[0].readTime)O.skew=T(j[0].readTime)-Date.now();O.live=true}catch(e){if(/PERMISSION|403/.test(String(e.message)))O.live=false;else return false}return O.live}
const now=()=>Date.now()+O.skew;       // the database's clock, which is the one the rules go by
async function record(force){if(!ready())return null;if(O.rec&&!force&&O.rec._id===uid())return O.rec;let d=await rd('online/'+uid());
 if(!d){await fsCommit([mk('online/'+uid(),{n:me(),r:1000,w:0,l:0,t:0,m:''},['at'])]);d=await rd('online/'+uid())}return O.rec=d}
const prof=new Map();async function who(u){if(prof.has(u))return prof.get(u);const c=PROF.cache.get(u);if(c){prof.set(u,c);return c}const p=fsGet('profiles/'+u).catch(()=>null).then(d=>{d=d||{username:'member'};d.uid=u;prof.set(u,d);return d});prof.set(u,p);return p}
const elo=(a,b,s)=>Math.round(a+32*(s-1/(1+10**((b-a)/400))));
const ABC='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',code=()=>{const r=crypto.getRandomValues(new Uint32Array(6));return [...r].map(x=>ABC[x%32]).join('')};
const side=(r,m='')=>({n:me(),r,s:0,d:false,m,k:'',e:0});

async function create(g,{to='',open=false,live:lv=true,m=''}={}){const r=await record(true),c=code(),seed=crypto.getRandomValues(new Uint32Array(1))[0]%1e9;
 await fsCommit([mk('matches/'+c,{game:g,seed,live:lv,open:open?g:'',to,host:uid(),guest:'',pl:to?[uid(),to]:[uid()],h:side(r.r,m),g:{},f:false,w:''},['h.p','at','st'])]);return c}
async function join(M){const r=await record(true);await fsCommit([upd('matches/'+M._id,{guest:uid(),open:'',pl:[M.host,uid()],g:side(r.r)},['guest','open','pl','g'],['g.p','st'])])}
// the result, with both ratings, in one step; the other player's device may get there first, which is just as good
async function settle(M){const w=winner(M);if(!w||M.f)return M;const [a,b]=await Promise.all([rd('online/'+M.host),rd('online/'+M.guest)]);if(!a||!b)return M;
 const s=w==='t'?.5:w==='h'?1:0,L=(o,p,x,u)=>upd('online/'+u,{r:elo(o.r,p.r,x),w:o.w+(x===1?1:0),l:o.l+(x===0?1:0),t:o.t+(x===.5?1:0),m:M._id},['r','w','l','t','m'],['at']);
 try{await fsCommit([upd('matches/'+M._id,{f:true,w},['f','w']),L(a,b,s,M.host),L(b,a,1-s,M.guest)]);const mine=M.host===uid();M.move=mine?elo(a.r,b.r,s)-a.r:elo(b.r,a.r,1-s)-b.r;M.f=true;M.w=w;O.rec=null;return M}
 catch(e){const f=await rd('matches/'+M._id).catch(()=>null);return f||M}}
const gone=(M,s)=>!s.d&&(M.live?now()>T(s.p)+102e3:now()>T(M.st)+48*36e5+2000);
const winner=M=>!M.guest?'':M.h.d&&M.g.d?(M.h.s>M.g.s?'h':M.g.s>M.h.s?'g':'t'):M.h.d&&M.h.s>=0&&gone(M,M.g)?'h':M.g.d&&M.g.s>=0&&gone(M,M.h)?'g':'';
const mineK=M=>M.host===uid()?'h':'g',foeK=M=>M.host===uid()?'g':'h';

// ------------------------------------------------------------------ one match on this device: keeps the record fresh and sends our side
class Net{constructor(M){this.M=M;this.k=mineK(M);this.o=foeK(M);this.my={...M[this.k]};this.stopd=false;this.dirty={};this.sent=0;this.cb=[];this.loop()}
 get foe(){return this.M[this.o]&&this.M[this.o].n?this.M[this.o]:null}
 on(f){this.cb.push(f);return this}
 // reading: quick while a move is awaited, slower while both are busy, and hardly at all on a hidden tab
 async loop(){while(!this.stopd){await new Promise(r=>{this.wake=r;setTimeout(r,document.hidden?9000:this.fast?1500:this.idle?8000:3200)});if(this.stopd)return;
   try{await this.flush();const d=await rd('matches/'+this.M._id);if(!d){this.lost=1;this.emit();continue}this.M=d;this.err=0;this.emit()}catch(e){this.err=(this.err||0)+1;this.emit()}}}
 emit(){for(const f of this.cb)try{f(this)}catch(e){console.warn('online',e)}}
 put(x){Object.assign(this.my,x);Object.assign(this.dirty,x);return this}
 // our side goes out with the next read, or as a "still here" every 25 seconds
 async flush(force){const x=this.dirty,ks=Object.keys(x);if(!ks.length&&!force&&(this.my.d||Date.now()-this.sent<25000))return;this.dirty={};this.sent=Date.now();
  try{await fsCommit([upd('matches/'+this.M._id,{[this.k]:Object.fromEntries(ks.map(k=>[k,x[k]]))},ks.map(k=>this.k+'.'+k),[this.k+'.p'])])}catch(e){this.dirty={...x,...this.dirty};throw e}}
 async send(x){this.put(x);for(let i=0;i<4;i++)try{await this.flush();return true}catch(e){if(/PERMISSION|403/.test(String(e.message)))return false;await new Promise(r=>setTimeout(r,700*2**i))}return false}
 stop(){this.stopd=true;if(this.wake)this.wake()}}

// ------------------------------------------------------------------ the match screen (over the page, like every game)
let CUR=null;
function close(){if(!CUR)return;const c=CUR;CUR=null;c.dead=1;if(c.run&&c.run.stop)c.run.stop();const o=$('pgame');if(o)o.remove();document.body.classList.remove('noscroll');
 const N=c.net;if(!N)return;const M=N.M;
 // leaving: an open game is taken down; a live game you were playing is given up; a slow challenge just waits for you
 if(!M.guest){if(!M.to)fsCommit([wDel('matches/'+M._id)]).catch(()=>{});N.stop()}
 else if(!N.my.d&&M.live&&!M.f){N.send({s:-1,d:true}).then(()=>N.stop())}else N.flush().catch(()=>{}).then(()=>N.stop());
 setTimeout(()=>{if(st.view==='online')B.refresh()},300)}
addEventListener('hashchange',()=>{if(CUR)close()});
function shell(g){if($('pgame'))close();const o=document.createElement('div');o.id='pgame';o.className='pgame pgon';
 o.innerHTML=`<div class="pgbar"><b>${E(G[g].n)}</b><span id="pghud"></span><button type="button" class="bfsx" aria-label="Leave the game">×</button></div><div class="onbar" id="onbar" hidden></div><div class="pgstage" id="pgstage"></div>`;
 document.body.appendChild(o);document.body.classList.add('noscroll');const c=CUR={g,el:o};
 o.querySelector('.bfsx').onclick=()=>{const N=c.net;if(N&&N.M.guest&&!N.my.d&&N.M.live&&!c.ask){c.ask=1;toast('Leaving now counts as a loss. Press × again to leave.','bad');setTimeout(()=>c.ask=0,4000);return}close()};return c}
const av=(p,s=58)=>uAv(Object.assign({},p),s);
const face=(n,r,p,x='')=>`<div class="onface"><span class="onav">${p?av(p,64):'<i class="onq">?</i>'}</span><b>${E(n)}</b><small>${r!=null?`Rating ${r}`:'&nbsp;'}</small>${x}</div>`;
const card=(h,cls='')=>{const s=$('pgstage');if(s)s.innerHTML=`<div class="oncard ${cls}">${h}</div>`};

// the bar over the game: both names, both scores, the reactions
function bar(c){const el=$('onbar');if(!el||!c.net)return;const N=c.net,f=N.foe;el.hidden=!f;if(!f)return;const a=N.my.s,b=f.s,mx=Math.max(1,a,b);
 const h=`<div class="onp me"><b>${E(N.my.n)}</b><i style="--v:${a/mx}"></i><em>${Math.max(0,a)}</em></div><button type="button" class="onemo" aria-label="Send a reaction">☺</button><div class="onp"><em>${f.s<0?'Left':Math.max(0,b)}</em><i style="--v:${Math.max(0,b)/mx}"></i><b>${E(f.n)}${f.d&&f.s>=0?' ✓':''}</b></div>`;
 if(el._h!==h){const was=el.querySelectorAll('em')[1];const old=was&&was.textContent;el._h=h;const menu=el.querySelector('.onem');el.innerHTML=h;if(menu)el.append(menu);const nu=el.querySelectorAll('em')[1];if(old!=null&&old!==nu.textContent&&nu.animate)nu.animate([{transform:'scale(1.7)',color:'#facc15'},{transform:'scale(1)'}],{duration:500,easing:'ease-out'})
  el.querySelector('.onemo').onclick=e=>{e.stopPropagation();const o=el.querySelector('.onem');if(o){o.remove();return}const m=document.createElement('div');m.className='onem';m.innerHTML=EMO.map((t,i)=>`<button type="button" data-i="${i}">${EMI[i]} ${t}</button>`).join('');m.onclick=x=>{const b=x.target.closest('[data-i]');if(!b)return;x.stopPropagation();m.remove();react(c,+b.dataset.i)};el.append(m)}}
 const fe=f.e||0;if(c.fe==null)c.fe=fe;if(fe>c.fe){c.fe=fe;bubble(EMI[fe%10]+' '+EMO[fe%10],0)}}
function react(c,i){const N=c.net;if(Date.now()-(c.et||0)<2500)return;c.et=Date.now();const n=Math.floor((N.my.e||0)/10)+1;N.put({e:n*10+i});N.flush().catch(()=>{});bubble(EMI[i]+' '+EMO[i],1)}
function bubble(t,mine){const o=$('pgame');if(!o)return;const b=document.createElement('div');b.className='onbub'+(mine?' me':'');b.textContent=t;o.append(b);setTimeout(()=>b.remove(),2600)}

// waiting for somebody to join
function lobby(c,M,kind){c.net=new Net(M);c.net.fast=1;const link=`https://bengasparian.github.io/bfs/#s/play/online/${M._id}`;let t0=Date.now(),n=0;
 card(`<span class="onring"></span><h3>${kind==='quick'?'Looking for a player':kind==='friend'?`Waiting for ${E(c.to||'your friend')}`:'Share this code'}</h3>${kind==='code'?`<div class="oncode" aria-label="Game code">${M._id.split('').map(x=>`<i>${x}</i>`).join('')}</div><div class="onbt"><button type="button" class="btn" id="oncopy">Copy the invite link</button></div>`:''}
  <p id="onmsg">${kind==='quick'?'Anybody who picks Quick Match for this game joins you.':kind==='friend'?'They see the challenge on their Play page. Keep this open: this game needs you both.':'Your friend types it on the Play page, under Online, or opens the link.'}</p><p class="bmut" id="onwt"></p>`,'wait');
 const cp=$('oncopy');if(cp)cp.onclick=()=>{const txt=link;if(navigator.share&&matchMedia('(pointer:coarse)').matches)navigator.share({text:`Play me in ${G[M.game].n} on BFS`,url:txt}).catch(()=>{});else navigator.clipboard.writeText(txt).then(()=>{cp.textContent='Copied'}).catch(()=>{cp.textContent=txt})};
 const tm=setInterval(()=>{if(c.dead||c.on_){clearInterval(tm);return}const s=Math.round((Date.now()-t0)/1000),w=$('onwt');if(w)w.textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
  if(kind==='quick'&&s===45&&$('onmsg'))$('onmsg').innerHTML='Nobody is waiting right now. Stay a little longer, or close this and send a friend a challenge they can play any time.'},1000);
 c.net.on(async N=>{if(c.dead||c.on_)return;if(N.lost){close();return}
  if(N.M.guest){c.on_=1;clearInterval(tm);meet(c);return}
  // two people can start waiting in the same second: the later one joins the earlier one
  if(kind==='quick'&&++n%4===0&&!c.sw){const o=(await q1('matches','open','EQUAL',M.game,10).catch(()=>[])).filter(x=>x._id!==M._id&&fresh(x)&&(T(x.at)<T(N.M.at)||T(x.at)===T(N.M.at)&&x._id<M._id))[0];if(o&&!c.dead&&!c.on_&&!N.M.guest){c.sw=1;try{await fsCommit([wDel('matches/'+M._id)]);await join(o);const f=await rd('matches/'+o._id);N.stop();c.net=new Net(f);c.net.fast=1;c.on_=1;meet(c)}catch(e){close();toast('That did not work. Try again.','bad')}}}})}
const fresh=x=>x.host!==uid()&&!x.guest&&now()-T(x.h&&x.h.p)<70e3;

// both are here: the names, then the game (or first the part you set up for each other)
async function meet(c){const N=c.net,M=N.M;N.fast=0;const f=N.foe,[a,b]=await Promise.all([who(uid()),f?who(M[N.o==='h'?'host':'guest']):null]);if(c.dead)return;
 card(`<small class="onk">${E(ON[M.game].t)}</small><div class="onvs">${face(N.my.n,N.my.r,a)}<span class="onv">V</span>${f?face(f.n,f.r,b):face('Waiting to join')}</div><p>${E(ON[M.game].d)}</p>`,'vs');
 N.on(()=>bar(c));bar(c);await new Promise(r=>setTimeout(r,2600));if(c.dead)return;if(ON[M.game].set&&!N.my.m)setup(c);else begin(c)}
function setup(c){const N=c.net,g=N.M.game,f=N.foe?N.foe.n:'your opponent';(g==='hr'?pitchSheet:callSheet)($('pgstage'),f,async m=>{card('<span class="onring"></span><h3>Sending it</h3>','wait');if(!(await N.send({m}))){toast('That did not send. Check your connection.','bad')}if(!c.dead)begin(c)})}
// pick the eight pitches they have to hit
const PT=[['Fastball','Hard and straight'],['Changeup','Slower than it looks'],['Curveball','Drops off the table'],['Cutter','Late break away'],['Sinker','Hard with sink']];
const ZW=.216,ZL=.5,ZH=1.07;
function pitchSheet(el,name,ok){const L=[];let t=0;const balls=()=>L.filter(p=>!inZ(p)).length,inZ=p=>Math.abs(p[1])<=ZW+.037&&p[2]>=ZL-.037&&p[2]<=ZH+.037,VW=1.1,VH=1.25,Y0=.15;
 const px=(x,y)=>[(x+VW/2)/VW*100,(1-(y-Y0)/VH)*100];
 const draw=()=>{const [x1,y1]=px(-ZW,ZH),[x2,y2]=px(ZW,ZL);el.innerHTML=`<div class="oncard set"><small class="onk">Pitch ${Math.min(8,L.length+1)} of 8</small><h3>Pitch to ${E(name)}</h3><p>Pick a pitch, then tap where it goes. Three at most can miss the zone, and a ball they leave alone is worth 5 points to them.</p>
  <div class="onpt" role="group" aria-label="Pitch">${PT.map((p,i)=>`<button type="button" data-t="${i}" class="${i===t?'on':''}"><b>${p[0]}</b><small>${p[1]}</small></button>`).join('')}</div>
  <svg class="onzone" viewBox="0 0 100 113.6" role="img" aria-label="Strike zone: tap to place the pitch"><rect x="${x1}" y="${y1*1.136}" width="${x2-x1}" height="${(y2-y1)*1.136}"/><path d="M${x1+(x2-x1)/3} ${y1*1.136}v${(y2-y1)*1.136}M${x1+(x2-x1)*2/3} ${y1*1.136}v${(y2-y1)*1.136}M${x1} ${(y1+(y2-y1)/3)*1.136}h${x2-x1}M${x1} ${(y1+(y2-y1)*2/3)*1.136}h${x2-x1}"/>${L.map((p,i)=>{const [x,y]=px(p[1],p[2]);return `<g class="${inZ(p)?'':'out'}"><circle cx="${x}" cy="${y*1.136}" r="4.2"/><text x="${x}" y="${y*1.136+1.7}">${i+1}</text></g>`}).join('')}</svg>
  <div class="onbt"><button type="button" class="ghost" data-x="undo"${L.length?'':' disabled'}>Undo</button><button type="button" class="ghost" data-x="mix">Pick for me</button><button type="button" class="btn" data-x="go"${L.length<8?' disabled':''}>Send them</button></div></div>`};
 const add=(x,y)=>{if(L.length>=8)return;const p=[t,+Math.max(-.5,Math.min(.5,x)).toFixed(2),+Math.max(.2,Math.min(1.35,y)).toFixed(2)];if(!inZ(p)&&balls()>=3){toast('Three pitches off the plate is the limit.','bad');return}L.push(p);draw()};
 el.onclick=e=>{const b=e.target.closest('button'),z=e.target.closest('.onzone');if(b){if(b.dataset.t){t=+b.dataset.t;draw()}else if(b.dataset.x==='undo'){L.pop();draw()}else if(b.dataset.x==='mix'){while(L.length<8){t=Math.floor(Math.random()*5);const s=Math.random()<.8;add((Math.random()-.5)*(s?.4:.72),s?ZL+Math.random()*(ZH-ZL):ZL-.1+Math.random()*.7);if(balls()>=3&&!s)break}draw()}else if(b.dataset.x==='go'&&L.length===8){el.onclick=null;ok(L.map(p=>p.join(',')).join(';'))}return}
  if(z){const r=z.getBoundingClientRect();add(((e.clientX-r.left)/r.width-.5)*VW,Y0+(1-(e.clientY-r.top)/r.height)*VH)}};draw()}
const readPitches=m=>{const L=String(m||'').split(';').map(p=>p.split(',').map(Number)).filter(p=>p.length===3&&p.every(Number.isFinite)).slice(0,8).map(p=>[Math.max(0,Math.min(4,Math.round(p[0]))),Math.max(-.5,Math.min(.5,p[1])),Math.max(.2,Math.min(1.35,p[2]))]);while(L.length<8)L.push([0,0,.8]);return L};
// the defense's call sheet: two calls for each spot, mixed by the match's seed
const DEFN={c1:['Man','One safety deep'],c2:['Two deep','Zone, hard on long outside throws'],c3:['Three deep','Zone, safe against the bomb'],c4:['Four deep','Gives up the short stuff'],c0:['All-out blitz','No help behind it'],zb:['Zone blitz','Rushes a linebacker']};
const SPOT=[['First down','a'],['Second and short, or third and short','s'],['Long to go','l'],['Near your end zone','r']];
const spotOf=d=>d.yl>=80?3:d.down===1?0:d.dist<=4?1:2;
function callSheet(el,name,ok){const C=[['c3','c1'],['c1','zb'],['c4','c2'],['c1','c0']];const draw=()=>{el.innerHTML=`<div class="oncard set"><small class="onk">Your defense</small><h3>Stop ${E(name)}</h3><p>Two calls for every spot. They will see each of them about half the time, so make the pair hard to read.</p>${SPOT.map(([n],i)=>`<div class="oncall"><b>${n}</b><div>${Object.entries(DEFN).map(([k,[t,d]])=>`<button type="button" data-s="${i}" data-k="${k}" class="${C[i].includes(k)?'on':''}" title="${d}">${t}</button>`).join('')}</div></div>`).join('')}<p class="bmut" id="ondh">Tap a call to use it; it replaces your older pick for that spot.</p><div class="onbt"><button type="button" class="btn" data-x="go">Send the game plan</button></div></div>`};
 el.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.k){const L=C[+b.dataset.s];if(!L.includes(b.dataset.k)){L.shift();L.push(b.dataset.k)}draw();const h=$('ondh');if(h)h.textContent=`${DEFN[b.dataset.k][0]}: ${DEFN[b.dataset.k][1].toLowerCase()}.`}else if(b.dataset.x==='go'){el.onclick=null;ok(C.map(x=>x.join(',')).join(';'))}};draw()}
const readCalls=m=>{const L=String(m||'').split(';').map(x=>x.split(',').filter(k=>DEFN[k]));return SPOT.map((_,i)=>L[i]&&L[i].length?L[i]:['c3','c1'])};

// boxing is too quick for a database, so the two devices are joined directly, if both players say yes. That lets each device see the other's
// internet address, so it is asked every time, in plain words. A no, no answer, or a line that can't be made: both fight the same man instead
async function direct(c){const N=c.net,f=N.foe.n;let yes=null;N.fast=1;const their=()=>String(N.foe&&N.foe.k||'')[0];
 card(`<small class="onk">Before the bell</small><h3>Fight ${E(f)} directly?</h3><p>A live fight joins your two devices to each other, with nothing in between to slow it down. That means ${E(f)}'s device can see your internet (IP) address, which can give away roughly where you are, and yours can see theirs.</p><p class="bmut">Say no and you both fight the same computer opponent instead. The better fight wins.</p><div class="onbt"><button type="button" class="btn" id="onyes">Join us up</button><button type="button" class="ghost" id="onno">Same opponent instead</button></div>`,'set');
 await new Promise(r=>{const t0=Date.now(),t=setInterval(()=>{if(c.dead||their()==='n'||Date.now()-t0>40000){clearInterval(t);r()}},300);$('onyes').onclick=()=>{yes=true;clearInterval(t);r()};$('onno').onclick=()=>{yes=false;clearInterval(t);r()}});if(c.dead)return null;
 N.put({k:yes?'y':'n'});N.wake();if(!yes){N.fast=0;return null}
 card(`<span class="onring"></span><h3>Joining you and ${E(f)}</h3><p>This takes a few seconds.</p>`,'wait');const t0=Date.now();while(!c.dead&&!their()&&Date.now()-t0<45000)await new Promise(r=>setTimeout(r,200));
 let L=null;if(!c.dead&&their()==='y')try{const m=await import('./web3d/link.js');L=await m.link({host:N.k==='h',put:t=>{N.put({m:t});N.wake()},get:()=>N.foe&&N.foe.m,dead:()=>c.dead})}catch(e){console.warn('online link',e)}
 // both have to have it, or neither: a last word each way
 if(!c.dead){N.put({k:L?'yl':'yx',m:''});N.wake();const t1=Date.now();while(!c.dead&&String(N.foe&&N.foe.k||'').length<2&&their()==='y'&&Date.now()-t1<30000)await new Promise(r=>setTimeout(r,200));if(L&&N.foe.k!=='yl'){L.close();L=null}}
 N.fast=0;if(!L&&!c.dead){card(`<h3>Same opponent for both of you</h3><p>${their()==='n'?`${E(f)} would rather not be joined directly.`:'Your two devices could not reach each other.'} You both fight the same man. The better fight wins.</p>`,'wait');await new Promise(r=>setTimeout(r,2400))}return L}
async function begin(c){const N=c.net,g=N.M.game,o=ON[g];
 // a duel waits for the other half of the setup
 if(o.set&&!(N.foe&&N.foe.m)){if(!N.M.live){late(c,N.foe?`${N.foe.n} has not sent theirs yet.`:'Nobody has taken it yet.');return}
  N.fast=1;card(`<span class="onring"></span><h3>${E(N.foe?N.foe.n:'They')} ${g==='hr'?'is picking your pitches':'is drawing up the defense'}</h3><p>This starts by itself.</p>`,'wait');
  await new Promise(r=>{const f=()=>{if(c.dead||N.foe&&(N.foe.m||N.foe.d||gone(N.M,N.foe)))r()};N.on(f);f()});if(c.dead)return;N.fast=0;if(!N.foe.m){N.put({s:0,d:true});await N.flush().catch(()=>{});wait(c);return}}
 let lk=null;if(g==='bx'){lk=await direct(c);if(c.dead){if(lk)lk.close();return}}
 for(const s of ['3','2','1']){card(`<div class="oncount">${s}</div>`,'cnt');await new Promise(r=>setTimeout(r,620));if(c.dead)return}
 const on={seed:N.M.seed,live(v){v=Math.max(0,Math.min(200,Math.round(v)));if(v!==N.my.s&&!N.my.d){N.put({s:v});bar(c)}},finish(sc,line){end(c,sc,line)}};
 if(g==='bx'){on.name=N.foe.n;on.link=lk;on.host=N.k==='h'}
 if(g==='hr')on.pitches=readPitches(N.foe.m);
 if(g==='dr'){const L=readCalls(N.foe.m);on.defence=(d,r)=>{const x=L[spotOf(d)];return x[Math.floor(r()*x.length)]}}
 if(g==='pk'){const S=[],A=[],get=(k,i)=>{const L=String(N.foe&&N.foe[k]||'').split(';').filter(Boolean);return L[i]||null};
  on.duel={name:N.foe.n,shoot(i,v){S[i]=v;N.put({m:S.join(';')});N.fast=1;N.wake()},answer(i,v){A[i]=v;N.put({k:A.join(';')});N.fast=1;N.wake()},mine:i=>S[i],shot:i=>get('m',i),reply:i=>get('k',i),left:()=>!!(N.foe&&(N.foe.s<0||gone(N.M,N.foe)))}}
 const hud=t=>{const h=$('pghud');if(h)h.innerHTML=t};$('pgstage').innerHTML='';$('pgstage').onclick=null;
 if(g==='tr')c.run=P.trivia($('pgstage'),(s,l)=>end(c,s,l),hud,on);else c.run=window.BFS3D(MOD[g],$('pgstage'),()=>{},hud,{k:'online',on})}
async function end(c,sc,line){const N=c.net;c.line=line;c.run=null;sc=Math.max(0,Math.min(200,Math.round(sc)));card('<span class="onring"></span><h3>Sending your score</h3>','wait');N.fast=1;
 const pay=N.M.game==='pk'?Math.min(100,sc*16):N.M.game==='bx'?Math.min(80,Math.round(sc*.6)):Math.round(Math.min(100,sc)*.8);P.award(N.M.game,pay).then(r=>{c.pts=r&&r.saved?r.pts:0;const e=$('onpts');if(e&&c.pts)e.textContent=`+${c.pts} BFS points`}).catch(()=>{});
 if(!(await N.send({s:sc,d:true})))toast('Your score did not send. Check your connection.','bad');if(!c.dead)wait(c)}
// a slow challenge: your part is done, theirs comes later
function late(c,why){card(`<h3>${c.net.my.d?`You scored ${c.net.my.s}`:'Your half is in'}</h3><p>${E(why)} They have 48 hours. The result shows up under Your games on the Online page.</p><div class="onbt"><button type="button" class="btn" id="onok">Done</button></div>`,'wait');$('onok').onclick=close}
function wait(c){const N=c.net;const step=async()=>{if(c.dead||c.over)return;const M=N.M;
  if(M.f||winner(M)){c.over=1;const R=M.f?M:await settle(M);if(!c.dead)final(c,R);return}
  if(!M.live){if(!c.lt){c.lt=1;late(c,N.foe?`${N.foe.n} has not played yet.`:'Nobody has taken it yet.')}return}
  if(!c.wt){c.wt=1;card(`<span class="onring"></span><h3>You scored ${Math.max(0,N.my.s)}</h3><p>${E(c.line||'')}</p><p>${E(N.foe?N.foe.n:'They')} ${N.foe&&N.foe.s>N.my.s?'is ahead and':'is'} still playing.</p>`,'wait')}};N.on(step);step()}
async function final(c,M){const N=c.net,k=N.k,o=N.o,w=M.w||winner(M),won=w===k,tie=w==='t',a=M[k],b=M[o],mv=M.move!=null?M.move:null;N.idle=1;N.fast=0;
 const [x,y]=await Promise.all([who(uid()),who(M[o==='h'?'host':'guest'])]);if(c.dead)return;const r=await record(true).catch(()=>null),fr=O.fr.some(f=>f.ok&&f.members.includes(y.uid));if(c.dead)return;const d=r?r.r-a.r:mv;
 card(`<div class="onres ${tie?'tie':won?'won':'lost'}">${tie?'Tie game':won?'You win':'You lose'}</div><div class="onvs">${face(a.n,null,x,`<em>${Math.max(0,a.s)}</em>`)}<span class="onv">–</span>${face(b.n,null,y,`<em>${b.s<0?'Left':b.d?b.s:'Left'}</em>`)}</div>
  ${r?`<div class="onrt"><small>Online rating</small><b id="onrn">${a.r}</b><span class="${d>0?'up':d<0?'dn':''}">${d>0?'+':''}${d}</span></div>`:''}<p>${E(c.line||'')}</p><p id="onpts" class="bmut">${c.pts?`+${c.pts} BFS points`:''}</p>
  <div class="onbt"><button type="button" class="btn" id="onagain">Quick Match again</button>${fr?`<button type="button" class="ghost" id="onre">Challenge ${E(b.n)}</button>`:`<button type="button" class="ghost" id="onadd">Add ${E(b.n)} as a friend</button>`}<button type="button" class="ghost" id="onok">Done</button></div>`,'fini');
 const n=$('onrn');if(n&&d){const t0=performance.now();const tick=t=>{const u=Math.min(1,(t-t0)/900);if(!n.isConnected)return;n.textContent=Math.round(a.r+d*(1-(1-u)**3));if(u<1)requestAnimationFrame(tick)};requestAnimationFrame(tick)}
 if(won&&P.celebrate)P.celebrate();const g=M.game;$('onok').onclick=close;$('onagain').onclick=()=>{close();quick(g)};if($('onre'))$('onre').onclick=()=>{close();challenge(g,y.uid,b.n)};
 if($('onadd'))$('onadd').onclick=async e=>{const bt=e.currentTarget;bt.disabled=true;bt.textContent=await ask(y.uid)}}

// ------------------------------------------------------------------ starting a game
async function guard(){if(!MEMBERS()||!uid()){openAcc();return false}if(!me()){openAcc();toast('Pick a username first.');return false}if(!(await live())){toast('Online play is not switched on yet.','bad');return false}return true}
const fail=e=>{console.warn('online',e);const m=String(e&&e.message||e);if(CUR)close();toast(/NET/.test(m)?'No connection. Try again in a moment.':/PERMISSION|403/.test(m)?'That game is no longer open.':'That did not work. Try again.','bad')};
async function quick(g){if(!(await guard()))return;if(g==='any'){const L=(await rq({from:[{collectionId:'matches'}],where:{fieldFilter:{field:{fieldPath:'open'},op:'GREATER_THAN',value:val('')}},limit:20}).catch(()=>[])).filter(fresh);g=L.length?L[0].game:LS('bfs_ong')||'pk'}
 LS('bfs_ong',g);const c=shell(g);card('<span class="onring"></span><h3>Looking for a player</h3>','wait');
 try{const r=await record(true),L=(await q1('matches','open','EQUAL',g,15)),ok=L.filter(fresh).sort((a,b)=>Math.abs(a.h.r-r.r)-Math.abs(b.h.r-r.r));
  L.filter(x=>now()-T(x.h&&x.h.p)>11*6e4).slice(0,5).forEach(x=>fsCommit([wDel('matches/'+x._id)]).catch(()=>{}));       // games whose host left long ago
  for(const x of ok){try{await join(x);const M=await rd('matches/'+x._id);if(c.dead)return;c.net=new Net(M);meet(c);return}catch(e){}}
  if(c.dead)return;const id=await create(g,{open:true}),M=await rd('matches/'+id);if(c.dead){fsCommit([wDel('matches/'+id)]).catch(()=>{});return}lobby(c,M,'quick')}catch(e){fail(e)}}
async function withCode(g){if(!(await guard()))return;const c=shell(g);card('<span class="onring"></span>','wait');try{const M=await rd('matches/'+await create(g,{live:true}));if(!c.dead)lobby(c,M,'code')}catch(e){fail(e)}}
async function challenge(g,to,name){if(!(await guard()))return;const c=shell(g);c.to=name;card('<span class="onring"></span>','wait');
 try{const lv=ON[g].kind==='live',M=await rd('matches/'+await create(g,{to,live:lv}));if(c.dead)return;if(lv){lobby(c,M,'friend');return}c.net=new Net(M);c.on_=1;c.net.on(()=>bar(c));if(ON[g].set){(g==='hr'?pitchSheet:callSheet)($('pgstage'),name,async m=>{await c.net.send({m});late(c,`${name} gets the challenge now.`)})}else begin(c)}catch(e){fail(e)}}
async function enter(id){if(!(await guard()))return;id=String(id||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(id.length!==6){toast('A game code has six letters and numbers.','bad');return}
 try{let M=await rd('matches/'+id);if(!M){toast('No game with that code. It may have been taken down.','bad');return}const mine=(M.pl||[]).includes(uid())&&(M.host===uid()||M.guest===uid());
  if(M.guest&&!mine){toast('That game already has two players.','bad');return}if(M.host===uid()&&!M.guest&&M.live){toast('That is your own game. Send the code to a friend.','bad');return}
  if(M.live&&!M.guest&&now()-T(M.h.p)>70e3){toast(`${M.h.n} is not waiting any more.`,'bad');return}
  const c=shell(M.game);card('<span class="onring"></span>','wait');if(!mine){await join(M);M=await rd('matches/'+id)}if(c.dead)return;c.net=new Net(M);c.on_=1;const my=M[mineK(M)];if(M.f||my.d){c.net.on(()=>bar(c));bar(c);wait(c)}else meet(c)}catch(e){fail(e)}}

// ------------------------------------------------------------------ friends
async function ask(u){try{const f=await rd('friends/'+pairId(uid(),u)).catch(()=>null);if(f){if(f.ok)return 'Already friends';if(f.from!==uid()){await answer(f._id,true);return 'You are friends now'}return 'Request sent'}
  await fsCommit([mk('friends/'+pairId(uid(),u),{members:[uid(),u].sort(),from:uid(),ok:false,no:false},['at'])]);O.t=0;return 'Request sent'}catch(e){return /PERMISSION|403/.test(String(e.message))?'Verify your email first':'Did not send'}}
const answer=(id,ok)=>fsCommit([upd('friends/'+id,{ok,no:!ok},['ok','no'])]);
async function add(name){if(!(await guard()))return;name=String(name||'').trim().replace(/^@/,'').toLowerCase();if(!/^[a-z0-9_]{3,20}$/.test(name)){toast('Type a username.','bad');return}const p=await fsGet('usernames/'+name).catch(()=>null);if(!p||!p.uid){toast('No member with that username.','bad');return}if(p.uid===uid()){toast('That is you.');return}const r=await ask(p.uid);toast(E(r),/friends|sent/i.test(r)?'good':'bad');O.t=0;B.refresh()}

// ------------------------------------------------------------------ the Online page
async function load(force){if(!force&&Date.now()-O.t<8000)return;O.t=Date.now();
 const [r,f,m,o]=await Promise.all([record(),q1('friends','members','ARRAY_CONTAINS',uid(),100).catch(()=>[]),q1('matches','pl','ARRAY_CONTAINS',uid(),60).catch(()=>[]),rq({from:[{collectionId:'matches'}],where:{fieldFilter:{field:{fieldPath:'open'},op:'GREATER_THAN',value:val('')}},limit:20}).catch(()=>[])]);
 O.fr=f;O.open=o.filter(fresh);O.mt=m.sort((a,b)=>T(b.st)-T(a.st));
 // anything decided while you were away gets its result now; old finished games are cleared
 for(const x of O.mt)if(!x.f&&winner(x))settle(x).then(()=>{O.t=0});
 const old=O.mt.filter(x=>x.f&&now()-T(x.st)>14*864e5||!x.f&&x.host===uid()&&!x.guest&&now()-T(x.at)>72*36e5);if(old.length)fsCommit(old.slice(0,20).map(x=>wDel('matches/'+x._id))).catch(()=>{});
 return r}
const topR=()=>fsQuery('',{from:[{collectionId:'online'}],orderBy:[{field:{fieldPath:'r'},direction:'DESCENDING'}],limit:60}).then(L=>L.filter(x=>x.w+x.l+x.t>0).slice(0,25)).catch(()=>[]);
const rw=x=>`${x.w}-${x.l}${x.t?`-${x.t}`:''}`;
const RANK=[[1500,'Hall of Famer'],[1350,'MVP'],[1200,'All-Star'],[1080,'Pro'],[950,'Starter'],[0,'Rookie']],rank=r=>RANK.find(x=>r>=x[0]);
const nm=u=>{const p=prof.get(u);return p&&p.username||'member'};
B.render.online=async()=>{const hash=/^[A-Za-z0-9]{6}$/.test(st.arg||'')?st.arg:'';
 const games=`<div class="ongl">${Object.entries(ON).map(([k,o])=>`<div class="ong" style="--i:${Object.keys(ON).indexOf(k)}"><span class="oni">${ico(k)}</span><div><b>${E(G[k].n)}</b><small>${E(o.t)}</small><p>${E(o.d)}</p></div><div class="ongb"><button type="button" class="btn" data-onq="${k}">Quick Match</button><button type="button" class="ghost" data-onc="${k}">Get a code</button></div></div>`).join('')}</div>`;
 if(!MEMBERS()||!uid()||!me())return `<section class="onhero"><h3>Play somebody real</h3><p>Race a friend on the same challenge, throw them the pitches they have to hit, go one on one from the penalty spot, or box them. Wins move your online rating.</p>${MEMBERS()?'<button type="button" class="btn" onclick="openAcc()">Sign in or join to play</button>':'<p class="bmut">Online play needs BFS accounts, which are not set up on this copy of the site.</p>'}</section>${games.replace(/<div class="ongb">.*?<\/div>/g,'')}`;
 if(!(await live()))return `<section class="onhero"><h3>Online play is almost here</h3><p>${typeof isAdmin==='function'&&isAdmin()?'It opens the moment the new database rules are published: Firebase console, Firestore Database, Rules, paste <code>firestore.rules</code> from the repository, Publish.':'It is being switched on. Every game plays on your own until then.'}</p><a class="btn" href="#s/play/games">All games</a></section>${games.replace(/<div class="ongb">.*?<\/div>/g,'')}`;
 await load().catch(()=>{});const top=await topR();const r=O.rec||{r:1000,w:0,l:0,t:0};await Promise.all([...new Set(O.fr.flatMap(f=>f.members).concat(O.mt.flatMap(m=>m.pl)))].filter(u=>u&&u!==uid()).slice(0,60).map(who));
 if(hash){st.arg='';setTimeout(()=>enter(hash),50)}
 const k=rank(r.r),nx=RANK[RANK.indexOf(k)-1],pos=top.findIndex(x=>x._id===uid()),fr=O.fr.filter(f=>f.ok),inn=O.fr.filter(f=>!f.ok&&!f.no&&f.from!==uid()),out=O.fr.filter(f=>!f.ok&&f.from===uid()),oth=f=>f.members.find(u=>u!==uid());
 const act=O.mt.filter(m=>!m.f),done=O.mt.filter(m=>m.f).slice(0,8),ago=t=>{const s=(now()-t)/1000;return s<90?'just now':s<5400?Math.round(s/60)+' min ago':s<129600?Math.round(s/3600)+' h ago':Math.round(s/86400)+' days ago'};
 const row=m=>{const k_=mineK(m),o=foeK(m),a=m[k_],b=m[o]||{},u=m.pl.find(x=>x!==uid()),n=b.n||(u?nm(u):'Open'),to=m.to===uid()&&!m.guest,left=Math.max(0,48-(now()-T(m.st))/36e5);
  if(m.f){const w=m.w==='t'?'T':m.w===k_?'W':'L';return `<li><i class="onw ${w}">${w}</i><span class="oni s">${ico(m.game)}</span><div><b>${E(n)}</b><small>${E(G[m.game].n)} · ${ago(T(m.st))}</small></div><em>${Math.max(0,a.s)}–${b.s<0?'left':b.s}</em></li>`}
  if(to&&m.live&&now()-T(m.h.p)>70e3)return '';
  const st_=to?'wants to play you':a.d?`You scored ${a.s}. Waiting for them`:ON[m.game].set&&!(b.m)?'Waiting for their half':'Your turn',go=to||m.guest&&!a.d&&(!ON[m.game].set||b.m||!a.m);
  return `<li class="${go?'hot':''}"><span class="oni s">${ico(m.game)}</span><div><b>${E(n)}</b><small>${E(G[m.game].n)} · ${st_}${!m.live&&m.guest?` · ${Math.ceil(left)} h left`:''}</small></div>${go?`<button type="button" class="btn" data-one="${m._id}">${to?'Accept':'Play'}</button>`:''}${to?`<button type="button" class="ghost" data-onx="${m._id}">No thanks</button>`:!m.guest&&m.host===uid()?`<button type="button" class="ghost" data-onx="${m._id}">Cancel</button>`:''}</li>`};
 const actH=act.map(row).join('');
 return `<section class="onme"><div class="onmr"><span class="onav">${av(Object.assign({uid:uid()},PROF.me),60)}</span><div><small>${E(k[1])}</small><b data-cnt>${r.r}</b><span>${rw(r)}${pos>=0?` · No. ${pos+1} of all members`:''}</span></div></div><div class="onmp"><i style="width:${nx?Math.max(3,Math.min(100,(r.r-Math.max(k[0],800))/(nx[0]-Math.max(k[0],800))*100)):100}%"></i><small>${nx?`${nx[0]-r.r} to ${nx[1]}`:'Top rank'}</small></div><div class="onbt"><button type="button" class="btn" data-onq="any">Quick Match, any game</button><form id="oncf"><input id="oncode" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Game code" aria-label="Game code"><button class="ghost">Join</button></form></div></section>
 ${O.open.length?`<section class="psec"><div class="bsech"><h3>Waiting right now</h3></div><ul class="onl">${O.open.map(m=>`<li class="hot"><span class="oni s">${ico(m.game)}</span><div><b>${E(m.h.n)}</b><small>${E(G[m.game].n)} · rating ${m.h.r}</small></div><button type="button" class="btn" data-one="${m._id}">Play</button></li>`).join('')}</ul></section>`:''}
 ${actH?`<section class="psec"><div class="bsech"><h3>Your games</h3></div><ul class="onl">${actH}</ul></section>`:''}
 <div class="oncols"><section class="psec"><div class="bsech"><h3>Games</h3></div>${games}</section>
 <div><section class="psec"><div class="bsech"><h3>Friends</h3><span class="bmut">${fr.length||''}</span></div><form id="onaf" class="onaf"><input id="onan" maxlength="21" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Add by username" aria-label="Add a friend by username"><button class="btn">Add</button></form>
 <ul class="onl">${inn.map(f=>`<li class="hot"><span class="onav s">${av(prof.get(oth(f)),34)}</span><div><b>${E(nm(oth(f)))}</b><small>wants to be friends</small></div><button type="button" class="btn" data-ony="${f._id}">Accept</button><button type="button" class="ghost" data-onn="${f._id}">No</button></li>`).join('')}
 ${fr.map(f=>`<li><span class="onav s">${av(prof.get(oth(f)),34)}</span><div><b><a href="#u/${E(nm(oth(f)))}">${E(nm(oth(f)))}</a></b></div><button type="button" class="btn" data-onch="${oth(f)}">Challenge</button><button type="button" class="ghost onrm" data-onrm="${f._id}" aria-label="Remove ${E(nm(oth(f)))}">×</button></li>`).join('')}
 ${out.map(f=>`<li class="dim"><span class="onav s">${av(prof.get(oth(f)),34)}</span><div><b>${E(nm(oth(f)))}</b><small>Request sent</small></div>${f.no?'':`<button type="button" class="ghost" data-onrm="${f._id}">Take back</button>`}</li>`).join('')}${O.fr.length?'':'<li class="bmut">No friends here yet. Add one by username, or after any online game.</li>'}</ul></section>
 <section class="psec"><div class="bsech"><h3>Online ranking</h3></div><ol class="lbx onlb">${top.map((x,i)=>`<li class="${x._id===uid()?'me':''}"><i>${i+1}</i><a href="#u/${E(x.n)}">${E(x.n)}</a><small>${rw(x)}</small><b>${x.r}</b></li>`).join('')||'<li class="bmut">Nobody has finished an online game yet. The top spot is open.</li>'}</ol><p class="bmut">Everybody starts at 1000. A win over a higher rating moves you more (the Elo formula chess uses, up to 32 points a game).</p></section>
 ${done.length?`<section class="psec"><div class="bsech"><h3>Last results</h3></div><ul class="onl">${done.map(row).join('')}</ul></section>`:''}</div></div>`};
// picking the game for a challenge
function pickGame(u){const o=document.createElement('div');o.className='onpick';o.innerHTML=`<div class="onpb" role="dialog" aria-modal="true" aria-label="Choose a game"><h3>Challenge ${E(nm(u))}</h3>${Object.entries(ON).map(([k,x])=>`<button type="button" data-g="${k}"><span class="oni s">${ico(k)}</span><b>${E(G[k].n)}</b><small>${x.kind==='live'?'Both of you now':'Any time in 48 hours'}</small></button>`).join('')}<button type="button" class="ghost" data-g="">Cancel</button></div>`;
 const off=()=>{o.remove();removeEventListener('keydown',esc_)},esc_=e=>{if(e.key==='Escape')off()};addEventListener('keydown',esc_);o.onclick=e=>{const b=e.target.closest('[data-g]');if(!b&&e.target!==o)return;off();if(b&&b.dataset.g)challenge(b.dataset.g,u,nm(u))};document.body.append(o);o.querySelector('button').focus()}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-onq],[data-onc],[data-one],[data-onx],[data-ony],[data-onn],[data-onrm],[data-onch]');if(!b)return;const d=b.dataset;
 if(d.onq)return quick(d.onq);if(d.onc)return withCode(d.onc);if(d.one)return enter(d.one);if(d.onch)return pickGame(d.onch);
 b.disabled=true;try{if(d.onx)await fsCommit([wDel('matches/'+d.onx)]);else if(d.ony){await answer(d.ony,true);toast('You are friends now.','good')}else if(d.onn)await answer(d.onn,false);else if(d.onrm){if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Remove?';b.disabled=false;return}await fsCommit([wDel('friends/'+d.onrm)])}}catch(x){toast('That did not go through. Try again.','bad')}O.t=0;B.refresh()});
document.addEventListener('submit',e=>{if(e.target.id==='oncf'){e.preventDefault();enter($('oncode').value)}else if(e.target.id==='onaf'){e.preventDefault();add($('onan').value)}});

// a challenge or a friend request while you are elsewhere on the site: looked for once in a while, only when signed in and looking
const seen=new Set(LS('bfs_onseen')||[]);
async function ping(){if(document.hidden||!ready()||CUR||!(await live()))return;const [m,f]=await Promise.all([q1('matches','to','EQUAL',uid(),10),q1('friends','members','ARRAY_CONTAINS',uid(),100)]).catch(()=>[[],[]]);
 const C=m.filter(x=>!x.guest&&(!x.live||now()-T(x.h.p)<70e3)),R=f.filter(x=>!x.ok&&!x.no&&x.from!==uid()),n=C.length+R.length;badge(n);
 for(const x of C)if(!seen.has(x._id)){seen.add(x._id);toast(`<b>${E(x.h.n)}</b> challenges you in ${E(G[x.game].n)}. <a href="#s/play/online">See it</a>`)}
 for(const x of R)if(!seen.has(x._id)){seen.add(x._id);toast('<b>New friend request.</b> <a href="#s/play/online">See it</a>')}LS('bfs_onseen',[...seen].slice(-60));if(st.view==='online'&&!$('pgame')){O.t=0}}
function badge(n){document.querySelectorAll('a[href="#s/play/online"],a[href="#s/play/games"],a[data-sport="play"]').forEach(a=>{let b=a.querySelector('.onbdg');if(!n){if(b)b.remove();return}if(!b){b=document.createElement('span');b.className='onbdg';a.append(b)}b.textContent=n})}
setTimeout(ping,6000);setInterval(ping,90000);
// the page refreshes itself while you look at it (somebody new waiting, a friend's answer)
setInterval(()=>{if(st.view==='online'&&!CUR&&!document.hidden&&O.live&&ready()&&!(document.activeElement&&document.activeElement.tagName==='INPUT')&&!document.querySelector('.onpick'))B.refresh()},20000);
addEventListener('hashchange',()=>{if(st.view==='online'&&st.arg)B.refresh()});
// signing in or out changes this page
let lastU=ready();setInterval(()=>{const u=ready();if(u!==lastU){lastU=u;O.rec=null;O.t=0;if(st.view==='online'&&!CUR)B.refresh();if(u)ping()}},1500);
if(st.view==='online'&&document.body.dataset.tab==='hub')B.refresh();      // the page was opened before this file was here
window.BFSONLINE={quick,withCode,enter,challenge,games:ON,O,cur:()=>CUR,
 // account deletion: friendships, open and finished games, the rating
 async wipe(u){const L=await q1('friends','members','ARRAY_CONTAINS',u,300).catch(()=>[]),M=await q1('matches','pl','ARRAY_CONTAINS',u,300).catch(()=>[]);return [L.map(x=>wDel('friends/'+x._id)),[wDel('online/'+u),...M.map(x=>wDel('matches/'+x._id))]].filter(x=>x.length)}};
})();
