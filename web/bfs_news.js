/* BFS News and Search. The home page is a news page for every sport (a live scores strip, BFS's own stories, the NFL's
   BFS Originals and headlines from around the leagues); each sport's News page is the same, for that sport. Search
   looks through everything on BFS: teams, players, fighters, champions, stories, articles
   and pages; Enter opens every result. */
(()=>{
const B=BFS,SP=B.SP,E=BFSC.esc,st=B.st,$=id=>document.getElementById(id);
const ago=iso=>{const m=(Date.now()-new Date(iso))/6e4;if(!(m>=0))return '';return m<60?Math.max(1,Math.round(m))+'m':m<1440?Math.round(m/60)+'h':Math.round(m/1440)+'d'};
const SPS=s=>(SP[s]||{}).s||(SP[s]||{}).n||String(s||'').toUpperCase();
const KIND=()=>B.KIND||{};
const hasNFL=()=>typeof ART!=='undefined'&&Array.isArray(ART);
const CHI={line:'<path d="M3 17l5-6 4 3 6-8 3 2"/>',bars:'<path d="M5 20V10M10 20V4M15 20v-7M20 20V8"/>',scatter:'<circle cx="6" cy="16" r="1.6"/><circle cx="10" cy="9" r="1.6"/><circle cx="15" cy="13" r="1.6"/><circle cx="18" cy="6" r="1.6"/>',
 dumbbell:'<path d="M5 8h10M8 16h11"/><circle cx="5" cy="8" r="2"/><circle cx="15" cy="8" r="2"/><circle cx="8" cy="16" r="2"/><circle cx="19" cy="16" r="2"/>',range:'<path d="M5 7h12M8 12h11M4 17h9"/>',calib:'<path d="M4 20L20 4"/><circle cx="8" cy="15" r="1.6"/><circle cx="15" cy="9" r="1.6"/>',
 cbar:'<path d="M12 3v18M12 7h7M12 12H6M12 17h5"/>',pctl:'<path d="M4 7h14M4 12h9M4 17h12"/>',odds:'<rect x="3" y="9" width="18" height="6" rx="2"/>',versus:'<path d="M12 4v16M5 8h6M13 8h4M7 13h4M13 13h7"/>',fight:'<path d="M12 4v16M6 8h6M12 13h6"/>',odds2:'<path d="M4 7h14M4 12h9M4 17h12"/>',table:'<path d="M4 5h16v14H4zM4 10h16M4 15h16M10 5v14"/>'};
function chIcon(s){const c=(s.blocks||[]).find(b=>b.chart);const t=s.ct?s.ct:c?c.chart.type:(s.blocks||[]).some(b=>b.table)?'table':null;return t?`<svg class="nchi" viewBox="0 0 24 24" aria-hidden="true">${CHI[t]||CHI.line}</svg>`:''}
function visual(s,D){const t=D&&D.teams&&D.teams[s.team||(s.teams||[])[0]];if(s.player)return `<span class="nvis pl"><img src="${E(s.player.hs)}" alt="" loading="lazy" onerror="this.remove()"></span>`;
 if(t)return `<span class="nvis" style="--tc:${BFSC.vis(t.c,t.c2)}">${t.logo?`<img src="${E(t.logo)}" alt="" loading="lazy" onerror="this.remove()">`:''}</span>`;
 return `<span class="nvis sp"><svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON[s.sport]||B.ICON.all}</svg></span>`}
// a BFS story in a list
function storyRow(s,D){return `<a class="nwrow" href="#story/${E(s.id)}">${visual(s,D)}<span class="nrb"><span class="nk2"><b>${E(SPS(s.sport))}</b> · ${E(KIND()[s.kind]||'Analysis')}</span><b class="nh">${E(s.title)}</b><span class="nd">${E(s.dek||'')}</span><small>${chIcon(s)}${E(ago(s.first||s.at))}${s.first&&s.at&&s.at!==s.first?' · updated':''}</small></span></a>`}
B.storyRow=s=>storyRow(s,B.st.D[s.sport]);
// when an NFL article belongs in the list: its last update, but a correction made days later doesn't bring an old story back to the top
const artT=a=>{const p=new Date(a.pub||a.upd||0),u=new Date(a.upd||a.pub||0);return u-p>1728e5?p:u};
function artRow(a){const img=typeof artImg==='function'?artImg(a):null;return `<a class="nwrow" href="#news/a/${E(a.id)}">${img?`<span class="nvis ph"><img src="${E(img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()"></span>`:`<span class="nvis sp"><svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON.nfl}</svg></span>`}<span class="nrb"><span class="nk2"><b>NFL</b> · BFS Original${a.kind?' · '+E(({breaking:'Breaking',preview:'Game preview',outlook:'Game outlook',slate:'Sunday outlook',recap:'Recap',injuries:'Injury report',landscape:'Fantasy landscape'})[a.kind]||''):''}</span><b class="nh">${E(a.title)}</b><span class="nd">${E(a.dek||'')}</span><small>${E(ago(a.upd||a.pub))}</small></span></a>`}
function hlRow(h){return `<a class="hrow" href="${E(h.u)}" target="_blank" rel="noopener">${h.img?`<img src="${E(h.img)}" alt="" loading="lazy" onerror="this.remove()">`:''}<span><small><b>${E(SPS(h.sport))}</b> · ESPN · ${E(ago(h.at))}</small><b>${E(h.t)}</b></span></a>`}
// the lead story: a floodlit panel, the story on one side and the sport's own ball, puck, glove or trophy on the other (web/bfs_ui.js turns it in real
// 3D where the device can; everywhere else it is a still picture). The chart is inside the story, with its explanation
const OBJ=s=>B.isSoc(s)?'soccer':{nfl:'football',ncaaf:'football',nba:'basketball',wnba:'basketball',ncaam:'basketball',nhl:'puck',mlb:'baseball',boxing:'glove',play:'trophy'}[s]||'trophy';
const HALL={football:'football',basketball:'hoops',puck:'hockey',baseball:'baseball',soccer:'soccer'};
B.hob=(ob,eager)=>`<div class="hob" data-ob="${ob}" aria-hidden="true"><img src="assets3d/ob/${ob}.webp" width="640" height="640" alt="" decoding="async"${eager?' fetchpriority="high"':' loading="lazy"'} onerror="this.closest('.hob').remove()"></div>`;
B.OBJ=OBJ;B.HALL=o=>`url(assets3d/ob/hall_${HALL[o]||'boxing'}.webp)`;
function lead(s,D){const t=D&&D.teams&&D.teams[s.team||(s.teams||[])[0]],p=s.p?s:(s.blocks||[]).find(b=>b.p),ob=OBJ(s.sport);
 return `<a class="nlead" href="#story/${E(s.id)}" style="--tc:${t?BFSC.vis(t.c,t.c2):'var(--sp)'};--hall:url(assets3d/ob/hall_${HALL[ob]||'boxing'}.webp)"><div class="nlt"><span class="nk2">${t&&t.logo?`<img src="${E(t.logo)}" alt="" width="30" height="30" onerror="this.style.display='none'">`:''}<b>${E(SPS(s.sport))}</b> · ${E(KIND()[s.kind]||'Analysis')} · ${E(ago(s.first||s.at))}</span><h2>${E(s.title)}</h2><p class="nd">${E(s.dek||'')}</p>${p?`<p class="nlp">${E(p.p.replace(/\*\*/g,'').slice(0,240))}${p.p.length>240?'…':''}</p>`:''}<span class="nread">Read the story →</span></div>${B.hob(ob,true)}</a>`}
function second(s,D){const t=D&&D.teams&&D.teams[s.team||(s.teams||[])[0]];return `<a class="nsec" href="#story/${E(s.id)}" style="--tc:${t?BFSC.vis(t.c,t.c2):'var(--acc)'}">${visual(s,D)}<span class="nk2"><b>${E(SPS(s.sport))}</b> · ${E(KIND()[s.kind]||'Analysis')}</span><b class="nh">${E(s.title)}</b><span class="nd">${E(s.dek||'')}</span><small>${chIcon(s)}${E(ago(s.first||s.at))}</small></a>`}

// ---------------------------------------------------------------- the scores strip
const STRIP={};
async function strip(sports){
 const day=B.etDay();const L=await Promise.all(sports.map(async s=>{let G=await B.scoreboard(s,day).catch(()=>[]);
  if(!G.length&&s!=='mma'){const t=await B.scoreboard(s,B.addDays(day,1)).catch(()=>[]);G=t.slice(0,8)}
  const D=s==='mma'?null:await B.data(s);if(SP[s].coll){const top=new Set((D&&D.order||[]).slice(0,25));G=G.filter(g=>g.h&&g.a&&(g.h.rank||g.a.rank||top.has(g.h.id)||top.has(g.a.id)))}
  return G.map(g=>({s,g,D}))}));
 const all=L.flat().sort((a,b)=>(a.g.state==='in'?0:a.g.state==='pre'?1:2)-(b.g.state==='in'?0:b.g.state==='pre'?1:2)||new Date(a.g.date)-new Date(b.g.date)).slice(0,40);
 if(!all.length)return '';
 if(all.some(x=>x.g.state==='in'))setTimeout(()=>{const req=st.req;setTimeout(async()=>{if(req!==st.req||document.hidden||document.body.dataset.tab!=='hub'||st.view!=='news')return;const el=$('nstrip');if(el){const h=await strip(sports);if(req===st.req&&$('nstrip'))$('nstrip').outerHTML=h}},30000)},0);
 return `<div class="nstrip" id="nstrip" aria-label="Scores"><div class="nstrc">${all.map(x=>B.chip(x.s,x.g,x.D)).join('')}</div><a class="nstrm" href="${sports.length>1?'#s/all/scores':sports[0]==='nfl'?'#live':sports[0]==='mma'?'#s/mma/events':`#s/${sports[0]}/scores`}">All scores →</a></div>`}

// ---------------------------------------------------------------- News (home = every sport)
const ALLS=B.TEAMS.concat(['ucl','mma','boxing']);
// your home page (per browser): which sports, which sections, which kinds of stories
const HP0={sports:null,scores:1,top:1,latest:1,heads:1,side:1,kinds:{perf:1,analysis:1,preview:1,power:1,fantasy:1}};
function spread(F){const out=[],rest=F.slice();while(rest.length){const l1=out[out.length-1],l2=out[out.length-2];let j=0;
 // two of a kind in a row is fine when they're different sports; three never, while another kind is close by
 if(l1){const W=Math.min(12,rest.length),bad=x=>x.k===l1.k&&(!l2||l2.k===l1.k||x.sp===l1.sp);for(j=0;j<W&&bad(rest[j]);j++);if(j>=W)j=0}
 out.push(rest.splice(j,1)[0])}return out}
const HK={perf:['perf'],preview:['preview','upset','recap'],power:['power','poll','season','chase','case'],fantasy:['player']};
const kindGroup=k=>Object.keys(HK).find(g=>HK[g].includes(k))||'analysis';
function homePrefs(){try{const v=JSON.parse(localStorage.getItem('bfs_home')||'null');return v?Object.assign({},HP0,v,{kinds:Object.assign({},HP0.kinds,v.kinds||{})}):HP0}catch(e){return HP0}}
B.homePrefs=homePrefs;
// the sports filter on the home page: one entry per sport bar item (soccer opens the last league used)
const NAVS=()=>B.ORDER.filter(k=>k!=='all').map(k=>k==='soccer'?[B.lastSoc(),'Soccer']:[k,SPS(k)]);
B.render.news=async(sport,req)=>{
 const HP=sport==='all'?homePrefs():HP0;
 const sports=sport==='all'?(HP.sports&&HP.sports.length?ALLS.filter(x=>HP.sports.includes(x)||(x==='ucl'&&HP.sports.includes('soccer'))||(B.isSoc(x)&&HP.sports.includes('soccer'))):ALLS):[sport];
 // the page needs only the headlines (stories_head.json, a tenth of the full stories), with the colors and badges of the teams in them. The full
  // stories are fetched when one is opened, the leagues' own files by the side panel once the page is up
  const all=()=>Promise.all(sports.map(s=>SP[s]&&SP[s].team?B.data(s):null));let S=await B.data('stories_head'),Ds;if(S&&S.teams)Ds=sports.map(s=>({teams:S.teams[s]||{}}));else [S,Ds]=await Promise.all([B.data('stories'),all()]);
 // the scores come from ESPN one league at a time: the page doesn't wait for them. The last strip (or an empty one the same height) holds the place
 const sk=sports.join(),strp=STRIP[sk]!=null?STRIP[sk]:'<div class="nstrip wait" id="nstrip" aria-hidden="true"></div>';
 const DM={};sports.forEach((s,i)=>DM[s]=Ds[i]);
 let L=(S&&S.stories||[]).filter(s=>sports.includes(s.sport)&&(sport!=='all'||HP.kinds[kindGroup(s.kind)]!==0));
 // what leads: the newest important story (fresh power rankings, upsets, previews and streaks ahead of evergreen pieces)
 const W={chase:2.4,case:2,close:1.4,poisson:1.3,regress:1.3,news:1.8,deep:1.7,upset:1.6,preview:1.5,power:1.4,season:1.4,perf:1.3,streak:1.3,skid:1.3,sim:1.3,market:1.3,recap:1.2,player:1.1,turn:1.1};
 const age=s=>(Date.now()-new Date(s.first||s.at))/36e5;
 L=L.slice().sort((a,b)=>new Date(b.first||b.at)-new Date(a.first||a.at));
 const pick=L.slice(0,30).sort((a,b)=>(W[b.kind]||1)/(1+age(b)/18)-(W[a.kind]||1)/(1+age(a)/18));
 // under it: two more, each a different kind of story (and sport, on the home page) from the lead and each other
 const ld=pick[0],sec=[];for(const s of pick){if(sec.length>=2)break;if(s===ld)continue;const seen=[ld,...sec].filter(Boolean);if(seen.some(x=>x.kind===s.kind)||(sport==='all'&&seen.some(x=>x.sport===s.sport)))continue;sec.push(s)}
 for(const s of pick){if(sec.length>=2)break;if(s!==ld&&!sec.includes(s))sec.push(s)}
 const used=new Set([ld,...sec].filter(Boolean).map(s=>s.id));
 let feed=L.filter(s=>!used.has(s.id)).map(s=>({t:new Date(s.first||s.at),k:s.kind,sp:s.sport,h:storyRow(s,DM[s.sport])}));
 if((sport==='all'&&HP.kinds.fantasy!==0&&sports.includes('nfl')||sport==='nfl')&&hasNFL())feed=feed.concat(ART.slice().sort((a,b)=>artT(b)-artT(a)).slice(0,sport==='nfl'?40:12).map(a=>({t:artT(a),k:'nfl:'+(a.kind||''),sp:'nfl',h:artRow(a)})));
 feed.sort((a,b)=>b.t-a.t);
 // mix it up: big-game stories, previews, rankings, season pieces and fantasy land in batches when the data updates, so walk the
 // newest-first list and, where the next story would be the same kind as the last one, pull forward the nearest one that isn't
 // (looking at most 12 ahead, so nothing moves far from where its time puts it)
 feed=spread(feed);
 const n0=st.nmore||30,shown=feed.slice(0,n0);
 const filt=sport==='all'?`<nav class="nwfilt" aria-label="Sports"><button type="button" class="nwcust" data-homecust>⚙ Customize</button>${NAVS().map(([s,n])=>`<a href="#s/${s}/news">${E(n)}</a>`).join('')}</nav>`:'';
 const side=`<aside class="nwside"><div class="panel nhl" id="nheads"><h3>Around ${sport==='all'?'the leagues':sport==='boxing'?'boxing':'the '+E(SPS(sport))}</h3><div class="bload">Loading headlines…</div></div><div id="nside2"></div></aside>`;
 const fav=await B.favStrip(sports).catch(()=>'');
 const top=HP.top?`${ld?lead(ld,DM[ld.sport]):''}${sec.length?`<div class="nsecs">${sec.map(s=>second(s,DM[s.sport])).join('')}</div>`:''}`:'';
 const latest=(HP.latest&&(shown.length||!top))||!HP.top?`<h3 class="nfh">Latest from BFS</h3><div class="nlist">${(HP.top?shown:L.slice(0,n0).map(s=>({h:storyRow(s,DM[s.sport])}))).map(x=>x.h).join('')||'<div class="panel">No stories yet. BFS writes them as games are played.</div>'}</div>${feed.length>n0?'<button class="ghost nwmore" type="button" onclick="BFS.st.nmore=(BFS.st.nmore||30)+30;BFS.refresh()">More stories</button>':''}`:'';
 const html=`${fav}${HP.scores?strp:''}${filt}<section class="panel ndesk" id="ndesk" aria-live="polite" hidden></section><div class="nwrap2${HP.heads||HP.side?'':' noside'}"><div class="nmain">${top}
  ${latest}</div>${HP.heads||HP.side?side:''}</div>`;
 // after the page is in: scores, headlines and the side panels (they load from ESPN and the data files)
 if(HP.scores)strip(sports.filter(s=>s!=='boxing')).catch(()=>'').then(h=>{STRIP[sk]=h;const el=$('nstrip');if(req!==st.req||!el||h===el.outerHTML)return;const x=(el.querySelector('.nstrc')||el).scrollLeft,x2=el.scrollLeft;el.outerHTML=h;const n=$('nstrip');if(n&&x2)n.scrollLeft=x2;else if(n&&x&&n.querySelector('.nstrc'))n.querySelector('.nstrc').scrollLeft=x});
 if(sport!=='boxing')setTimeout(()=>{if(req===st.req)B.desk(sports,req)},0);
 setTimeout(async()=>{if(req!==st.req)return;
  const H=(await Promise.all(sports.filter(s=>sport!=='all'||(s!=='ncaam'&&(!B.isSoc(s)||s==='epl'))).map(s=>B.headlines(s,sport==='all'?3:12).catch(()=>[])))).flat().sort((a,b)=>new Date(b.at)-new Date(a.at)).slice(0,sport==='all'?14:12);
  const el=$('nheads');if(el&&!HP.heads){el.remove();return}if(el&&req===st.req)el.innerHTML=`<h3>Around ${sport==='all'?'the leagues':sport==='boxing'?'boxing':'the '+E(SPS(sport))}</h3>${H.length?H.map(hlRow).join(''):'<p class="bmut">No headlines right now.</p>'}<small class="bmut nsrc">Headlines link to ESPN.</small>`},0);
 setTimeout(async()=>{const s2=$('nside2');if(!s2||req!==st.req||!HP.side)return;let h='';(await all()).forEach((d,i)=>DM[sports[i]]=d);if(req!==st.req)return;
  if(sport==='all'){h=`<div class="panel"><h3>No. 1 in BFS Power</h3>${B.TEAMS.map(s=>{const D=DM[s];if(!D||!D.order||!D.order.length)return '';const t=D.teams[D.order[0]];return `<a class="ntop" href="#s/${s}/power"><small>${E(SPS(s))}</small>${B.logo(t.logo,t.ab)}<b>${E(t.s||t.n)}</b><span>${E(t.rec)}</span></a>`}).join('')}</div>`}
  else if(DM[sport]&&DM[sport].order){const D=DM[sport];h=`<div class="panel"><h3>BFS Power top 10</h3><ol class="bmini">${D.order.slice(0,10).map(t=>{const m=D.teams[t];return `<li><a href="#team/${sport}/${E(t)}">${B.logo(m.logo,m.ab)}<span>${E(m.s||m.n)}</span><small>${E(m.rec)}</small><b>${BFSC.sgn(m.P)}</b></a></li>`}).join('')}</ol><a class="bmore" href="#s/${sport}/power">Full rankings →</a></div>`}
  else if(sport==='mma'){const M=await B.data('mma');const e=M&&(M.upcoming||[])[0];if(e)h=`<div class="panel"><h3>Next: ${E(e.name)}</h3>${e.bouts.slice(0,5).map(b=>`<div class="nfight"><span>${E((M.fighters[b.a]||{}).n||'?')}</span><b>${b.p!=null?Math.round(b.p*100)+'%':''}</b><span>${E((M.fighters[b.b]||{}).n||'?')}</span></div>`).join('')}<a class="bmore" href="#s/mma/events">BFS picks for every fight →</a></div>`}
  else if(sport==='boxing'){const X=await B.data('boxing');const U=((X&&X.men)||[]).filter(d=>d.status==='undisputed');if(U.length)h=`<div class="panel"><h3>Undisputed champions</h3>${U.map(d=>`<div class="nfight"><span>${E(d.div)}</span><b>${E(d.top||'')}</b></div>`).join('')}<a class="bmore" href="#s/boxing/champs">Every belt →</a></div>`}
  if(req===st.req&&$('nside2'))$('nside2').innerHTML=h;},0);
 return html};

// side panels fold: tap a panel's title to open or close it (remembered on this device); long lists show the first few
document.addEventListener('click',e=>{const h=e.target.closest('.nwside .panel>h3');if(!h)return;const p=h.parentElement;p.classList.toggle('shut');
 try{const k='bfs_fold',m=JSON.parse(localStorage.getItem(k)||'{}');m[h.textContent.trim().slice(0,40)]=p.classList.contains('shut')?1:0;localStorage.setItem(k,JSON.stringify(m))}catch(x){}});
let foldQ=0;const foldScan=()=>{foldQ=0;let m={};try{m=JSON.parse(localStorage.getItem('bfs_fold')||'{}')}catch(x){}
 document.querySelectorAll('.nwside .panel').forEach(p=>{const h=p.querySelector(':scope>h3');if(!h)return;
  if(!p.dataset.fold){p.dataset.fold=1;h.setAttribute('role','button');h.tabIndex=0;if(m[h.textContent.trim().slice(0,40)])p.classList.add('shut')}
  const rows=p.querySelectorAll(':scope>.ntop,:scope>.hrow');if(rows.length>6&&!p.querySelector(':scope>.bshowall')){p.classList.add('clip');const b=document.createElement('button');b.type='button';b.className='ghost bshowall';b.textContent=`Show all ${rows.length}`;
   b.onclick=()=>{p.classList.toggle('clip');b.textContent=p.classList.contains('clip')?`Show all ${rows.length}`:'Show fewer'};p.appendChild(b)}})};
new MutationObserver(()=>{if(!foldQ)foldQ=requestAnimationFrame(foldScan)}).observe(document.documentElement,{childList:true,subtree:true});
// ---------------------------------------------------------------- a fantasy player (NBA, NHL, MLB) from search
// ---------------------------------------------------------------- search
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
const PAGES=[['Favorites','#s/all/fav','favorites my teams following starred'],['Scores today','#s/all/scores','scores live games today results schedule'],['Power rankings','#s/all/power','power rankings best teams'],...(B.PRANKS||['nfl','nba','nhl','mlb','wnba','ncaaf','ncaam','epl']).map(s=>[`${SP[s].n} player rankings`,`#s/${s}/pr`,'best players by position rating how good']),...['nfl','nba','nhl','mlb','wnba','ncaaf','ncaam'].map(s=>[`${SP[s].n} award races`,`#s/${s}/leaders`,'awards mvp race opoy dpoy rookie of the year heisman cy young hart trophy chances leaders']),['Quizzes and Pick\'em','#s/play/games','quiz trivia higher or lower guess the player daily grid pick em picks games'],
 ...['nfl','nba','nhl','mlb','wnba'].flatMap(k=>[[`${SP[k].n} playoff odds`,`#s/${k}/odds`,`${k} playoff odds chances picture bracket simulator title championship super bowl stanley cup world series projected standings`],[`${SP[k].n} injury report`,`#s/${k}/inj`,`${k} injuries injury report who is out hurt status`]]),
 ['Compare two teams','#vs/nfl','compare teams side by side head to head matchup who wins'],
 ['NFL fantasy rankings','#players','fantasy football rankings start sit projections'],['NFL trade values','#players/values','trade values trade chart dynasty'],['My league','#league','my league lineup waivers matchup roster'],['Mock draft','#draft','mock draft draft board'],
 ['Fantasy help: trade analyzer','#help','trade analyzer waivers trends matchups betting props parlays'],['How BFS works','#learn','learn how it works accuracy sources'],['NFL standings','#s/nfl/standings','nfl standings'],['NBA standings','#s/nba/standings','nba standings'],['NHL standings','#s/nhl/standings','nhl standings'],['MLB standings','#s/mlb/standings','mlb standings'],
 ['NBA fantasy','#s/nba/fantasy','nba fantasy basketball rankings categories'],['NHL fantasy','#s/nhl/fantasy','nhl fantasy hockey rankings'],['MLB fantasy','#s/mlb/fantasy','mlb fantasy baseball rankings'],['UFC fights and picks','#s/mma/events','ufc mma fights picks card'],['UFC rankings','#s/mma/rankings','ufc rankings pound for pound p4p'],['Boxing champions','#s/boxing/champs','boxing champions belts undisputed'],
 ['College football top 25','#s/ncaaf/power','college football cfb top 25 rankings poll'],["Men's college basketball top 25",'#s/ncaam/power','college basketball cbb march madness top 25 rankings']];
let IDX=null,IDXAT=0;
async function index(){if(IDX&&Date.now()-IDXAT<6e5)return IDX;const out=[];
 const T=B.TEAMS;const [Ds,Fs,M,X,S]=await Promise.all([Promise.all(T.map(s=>B.data(s))),Promise.all(['nba','nhl','mlb'].map(s=>B.data(s+'_fantasy'))),B.data('mma'),B.data('boxing'),B.data('stories')]);
 T.forEach((s,i)=>{const D=Ds[i];if(!D)return;D.order.forEach(t=>{const m=D.teams[t];out.push({k:'team',s,id:t,n:m.n,x:[m.s,m.ab,m.conf].filter(Boolean).join(' '),sub:`${SPS(s)} · ${m.rec} · BFS No. ${m.rk}`,img:m.logo,h:`#team/${s}/${t}`,w:SP[s].coll?.9:1.2})})});
 ['nba','nhl','mlb'].forEach((s,i)=>{const F=Fs[i];if(!F)return;F.players.forEach(p=>out.push({k:'player',s,id:p.id,n:p.n,x:[p.tm,p.pos].filter(Boolean).join(' '),sub:`${SPS(s)} · ${p.tm||''} ${p.pos||''} · ${BFSC.fmt(p.fp,1)} ${F.mode==='in'?'FP/G':'proj'}`,img:`https://a.espncdn.com/i/headshots/${SP[s].hs}/players/full/${p.id}.png`,h:`#p/${s}/${p.id}`,w:1+(p.own||0)/200}))});
 if(typeof P!=='undefined'&&Array.isArray(P))P.forEach(p=>out.push(Object.assign({k:'player',s:'nfl',id:p.id,n:p.n,x:[p.t,p.p,typeof TNAME!=='undefined'?TNAME[p.t]:''].filter(Boolean).join(' '),sub:`NFL · ${p.t} ${p.p}`,w:1.1},p.eid?{h:`#p/nfl/${p.eid}`,img:`https://a.espncdn.com/i/headshots/nfl/players/full/${p.eid}.png`}:{nfl:1})));
 if(M)Object.entries(M.fighters||{}).forEach(([id,f])=>{if(f.n&&(f.active||f.last))out.push({k:'fighter',s:'mma',id,n:f.n,x:[f.wc,f.country].filter(Boolean).join(' '),sub:`UFC · ${f.rec||''} · ${f.wc||''}`,img:`https://a.espncdn.com/i/headshots/mma/players/full/${id}.png`,h:`#fighter/${id}`,w:.9})});
 if(X)['men','women'].forEach(w=>(X[w]||[]).forEach(d=>Object.entries(d.champs||{}).forEach(([b,L])=>(L||[]).forEach(c=>out.push({k:'boxer',s:'boxing',n:c.name,x:`${d.div} ${b} champion`,sub:`Boxing · ${d.div}${w==='women'?' (women)':''} · ${b}`,h:'#s/boxing/champs',w:.9})))));
 if(S)(S.stories||[]).forEach(s=>out.push({k:'story',s:s.sport,id:s.id,n:s.title,x:(s.dek||'')+' '+(s.blocks||[]).filter(b=>b.p&&!b.x).map(b=>b.p).join(' ').slice(0,600),sub:`${SPS(s.sport)} · ${(B.KIND||{})[s.kind]||'Story'} · ${ago(s.first||s.at)} ago`,h:`#story/${s.id}`,t:s.first||s.at,w:1}));
 if(hasNFL())ART.forEach(a=>out.push({k:'story',s:'nfl',id:a.id,n:a.title,x:a.dek||'',sub:`NFL · BFS Original · ${ago(a.upd||a.pub)} ago`,h:`#news/a/${a.id}`,t:a.upd||a.pub,w:1}));
 PAGES.forEach(([n,h,x])=>out.push({k:'page',n,x,sub:'Page',h,w:.8}));
 out.forEach(o=>{o.nn=norm(o.n);o.nx=norm(o.x)});IDX=out;IDXAT=Date.now();return out}
function score(o,q,toks){const n=o.nn;let sc=0;
 if(n===q)sc=100;else if(n.startsWith(q))sc=80;else if(n.split(' ').some(w=>w.startsWith(q)))sc=65;else if(n.includes(q))sc=50;
 else if(toks.every(t=>n.includes(t)||o.nx.includes(t)))sc=toks.every(t=>n.includes(t))?45:o.k==='story'?25:30;
 else return 0;
 if(o.k==='story'&&o.t)sc+=Math.max(0,8-(Date.now()-new Date(o.t))/864e5);return sc*(o.w||1)}
async function find(q,lim){const Q=norm(q);if(Q.length<2)return [];const toks=Q.split(' ').filter(t=>t.length>1);const I=await index();
 return I.map(o=>[score(o,Q,toks),o]).filter(x=>x[0]>0).sort((a,b)=>b[0]-a[0]).slice(0,lim||400).map(x=>x[1])}
const KL={team:'Teams',player:'Players',fighter:'UFC fighters',boxer:'Boxing champions',story:'Stories',page:'Pages'};
function resRow(o){const img=o.img?`<img src="${E(o.img)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`:o.nfl&&typeof PI!=='undefined'&&typeof avatar==='function'&&PI[o.id]?avatar(PI[o.id],34):`<span class="srk">${o.k==='story'?'¶':o.k==='page'?'→':'•'}</span>`;
 const a=o.nfl?`href="#" data-pl="${E(o.id)}"`:`href="${E(o.h)}"`;return `<a class="srow" ${a}>${img}<span><b>${E(o.n)}</b><small>${E(o.sub||'')}</small></span></a>`}
B.search.results=async q=>{q=String(q||'').trim();
 B.ov(`<div class="sform2"><form id="sform2" role="search"><input id="sq2" type="search" value="${E(q)}" placeholder="Search BFS" aria-label="Search BFS" autocomplete="off"><button class="btn" type="submit">Search</button></form></div><div id="sres"><div class="bload">Searching…</div></div>`,'search');
 const f=$('sform2');if(f)f.onsubmit=e=>{e.preventDefault();const v=$('sq2').value.trim();if(v)location.hash='search/'+encodeURIComponent(v)};
 if(!q){$('sres').innerHTML='<p class="bmut">Type a team, player, fighter or story.</p>';return}
 const all=await find(q);
 const groups={};all.forEach(o=>(groups[o.k]=groups[o.k]||[]).push(o));
 const order=['team','player','fighter','boxer','story','page'];
 const el=$('sres');if(!el)return;
 el.innerHTML=all.length?`<p class="bmut">${all.length} result${all.length>1?'s':''} for “${E(q)}”</p>`+order.filter(k=>groups[k]).map(k=>`<section class="sgrp"><h3>${KL[k]} <small class="bmut">${groups[k].length}</small></h3><div class="slist">${groups[k].slice(0,k==='story'?30:k==='player'?40:20).map(resRow).join('')}</div></section>`).join('')
  :`<div class="panel">Nothing on BFS matches “${E(q)}”. Try a team or player name, or a sport.</div>`};
// typing: suggestions under the box; Enter: every result
let acT=null;
async function suggest(inp,box){const q=inp.value.trim();if(q.length<2){box.hidden=true;return}const R=(await find(q,8));if(inp.value.trim()!==q)return;
 box.innerHTML=(R.length?R.map(resRow).join(''):'')+`<a class="srow sall" href="#search/${encodeURIComponent(q)}"><span class="srk">↵</span><span><b>See everything for “${E(q)}”</b><small>Teams, players, stories, pages</small></span></a>`;box.hidden=false}
function wire(form,inp,box){if(!form||form.dataset.w)return;form.dataset.w='1';
 inp.addEventListener('input',()=>{clearTimeout(acT);acT=setTimeout(()=>suggest(inp,box),120)});
 inp.addEventListener('focus',()=>{index().catch(()=>{});if(inp.value.trim().length>1)suggest(inp,box)});
 inp.addEventListener('keydown',e=>{if(e.key==='Escape'){box.hidden=true;inp.blur()}});
 form.addEventListener('submit',e=>{e.preventDefault();const q=inp.value.trim();if(!q)return;box.hidden=true;inp.blur();document.body.classList.remove('sopen');location.hash='search/'+encodeURIComponent(q)});
 document.addEventListener('click',e=>{if(!form.contains(e.target))box.hidden=true;else if(e.target.closest('.srow'))setTimeout(()=>{box.hidden=true;document.body.classList.remove('sopen')},0)})}
B.search.open=()=>{const f=$('gsform'),i=$('gsq');if(!f)return;document.body.classList.add('sopen');wire(f,i,$('gsac'));setTimeout(()=>i.focus(),30)};
function init(){const f=$('gsform');if(f)wire(f,$('gsq'),$('gsac'));
 // the header's search button opens this search (it used to open the NFL player finder)
 document.addEventListener('click',e=>{const b=e.target.closest('#qsbtn');if(b){e.preventDefault();e.stopImmediatePropagation();if(document.body.classList.contains('sopen')){document.body.classList.remove('sopen')}else B.search.open()}
  if(e.target.closest('.sclose'))document.body.classList.remove('sopen')},true);
 // an NFL player picked from search opens his card; close the search first
 document.addEventListener('click',e=>{if(e.target.closest('#bfsov [data-pl], #gsac [data-pl]')){B.closeOv();document.body.classList.remove('sopen')}},true);
 addEventListener('keydown',e=>{if(e.key==='/'&&!/input|textarea|select/i.test((document.activeElement||{}).tagName||'')){e.preventDefault();B.search.open()}})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else setTimeout(init,0);
// fantasy player pages: #pl/<sport>/<id>
(()=>{const r0=B.route;B.route=h=>{const [k,a,b]=String(h||'').split('/');if(k==='pl'&&SP[a]&&b){if(document.body.dataset.tab!=='hub')B.openHub(a,'fantasy');try{history.replaceState(null,'','#'+h)}catch(e){}B.showPlayer(a,b);return true}return r0(h)}})();

// ---------------------------------------------------------------- favorites: star a team or a player; they lead the home page
// stored as {t:["nba:24",…],p:["nhl:3895074",…]} under bfs_fav, which follows a signed-in account to every device
const FV=()=>{try{const o=JSON.parse(localStorage.getItem('bfs_fav')||'{}');return {t:Array.isArray(o.t)?o.t:[],p:Array.isArray(o.p)?o.p:[]}}catch(e){return {t:[],p:[]}}};
const favHas=(k,key)=>FV()[k].includes(key);
function favSet(k,key,on){const o=FV();o[k]=o[k].filter(x=>x!==key);if(on)o[k].unshift(key);o[k]=o[k].slice(0,40);
 try{localStorage.setItem('bfs_fav',JSON.stringify(o))}catch(e){}if(window.__accDirty)window.__accDirty('bfs_fav')}
const STAR='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>';
function starBtn(k,key,what){const on=favHas(k,key);return `<button type="button" class="favbtn${on?' on':''}" data-bfav="${E(k+'|'+key)}" aria-pressed="${on}" title="${on?'Unfollow':'Follow'} ${E(what)}">${STAR}<span>${on?'Following':'Follow'}</span></button>`}
document.addEventListener('click',e=>{const b=e.target.closest('[data-bfav]');if(!b)return;const [k,key]=b.dataset.bfav.split('|'),on=!favHas(k,key);favSet(k,key,on);
 document.querySelectorAll(`[data-bfav="${CSS.escape(b.dataset.bfav)}"]`).forEach(x=>{x.classList.toggle('on',on);x.setAttribute('aria-pressed',on);const sp=x.querySelector('span');if(sp)sp.textContent=on?'Following':'Follow'});
 if(document.body.dataset.tab==='hub'&&['news','fav'].includes(B.st.view))B.refresh()});   // the page behind updates
const addStar=(k,key,what)=>{const h=document.querySelector('#bfsovc .tmh');if(h&&!h.querySelector('.favbtn'))h.insertAdjacentHTML('beforeend',starBtn(k,key,what))};
const T1=B.showTeam;B.showTeam=async(s,id)=>{await T1(s,id);const D=B.st.D[s],m=D&&D.teams&&D.teams[id];if(m)addStar('t',`${s}:${id}`,m.n||m.ab||'this team')};
B.fav={get:FV,has:favHas,set:favSet};B.starBtn=starBtn;
// the home page's "Following" strip and the Favorites page: each team's last result and next game, each player's BFS points
const favCards=async sports=>{const o=FV();const T=o.t.filter(x=>sports.includes(x.split(':')[0])),P=o.p.filter(x=>sports.includes(x.split(':')[0]));if(!T.length&&!P.length)return '';
 const Ds={};await Promise.all([...new Set(T.map(x=>x.split(':')[0]))].map(async s=>Ds[s]=await B.data(s)));
 const Fs={};await Promise.all([...new Set(P.map(x=>x.split(':')[0]))].map(async s=>Fs[s]=await B.data(s+'_fantasy')));
 const day=t=>new Date((t-0)*864e5+Date.UTC(2000,0,1)).toLocaleDateString(undefined,{month:'short',day:'numeric'});
 const cards=T.map(x=>{const [s,id]=x.split(':'),D=Ds[s],m=D&&D.teams&&D.teams[id];if(!m)return '';
  const G=(D.games||[]).filter(g=>(g[2]===id||g[3]===id)&&g[4]!=null&&g[5]!=null).sort((a,b)=>b[1]-a[1])[0];
  let last='';if(G){const home=G[2]===id,ms=home?G[4]:G[5],ts=home?G[5]:G[4],o=D.teams[home?G[3]:G[2]]||{};last=`<a href="#g/${s}/${E(G[0])}" class="${ms>ts?'bxw':ms<ts?'bxl':''}">${ms>ts?'W':ms<ts?'L':'D'} ${ms}-${ts} ${home?'vs':'@'} ${E(o.ab||'')}</a>`}
  const N=(D.next||[]).find(g=>g.h===id||g.a===id);let nx='';if(N){const home=N.h===id,o=D.teams[home?N.a:N.h]||{},pw=N.p!=null?(home?N.p:1-N.p):N.pH!=null?(home?N.pH:N.pA):null;nx=`<a href="#g/${s}/${E(N.id)}">${E(day(N.t))} ${home?'vs':'@'} ${E(o.ab||'')}${pw!=null?` · ${Math.round(pw*100)}%`:''}</a>`}
  return `<div class="fvc"><a class="fvh" href="#team/${s}/${E(id)}">${B.logo(m.logo,m.ab)}<span><b>${E(m.s||m.n)}</b><small>${E(SP[s].s||SP[s].n)} · ${E(m.rec||'')}</small></span></a><div class="fvg">${last?`<small>Last</small>${last}`:''}${nx?`<small>Next</small>${nx}`:''}</div></div>`}).join('');
 const pl=P.map(x=>{const [s,id]=x.split(':'),F=Fs[s],p=F&&F.players.find(y=>String(y.id)===id);return p?`<a class="fvp" href="#p/${s}/${E(id)}"><b>${E(p.n)}</b><small>${E(p.tm||'')} · ${BFSC.fmt(p.fp,1)} BFS pts</small></a>`:''}).join('');
 return cards+pl};
B.favStrip=async sports=>{const h=await favCards(sports);return h?`<section class="fvs"><div class="bsech"><h3>Following</h3><a class="bmore" href="#s/all/fav">Favorites →</a></div><div class="fvrow">${h}</div></section>`:''};
// ---------------------------------------------------------------- Favorites: your teams' games, their numbers, the stories about them, and a picker
const PICKL=B.TEAMS;
B.render.fav=async()=>{const o=FV(),mine=o.t.filter(x=>PICKL.includes(x.split(':')[0])),by={};mine.forEach(x=>{const [s,id]=x.split(':');(by[s]=by[s]||[]).push(id)});
 const day=B.etDay(),L=Object.keys(by);
 const [cards,boards,S]=await Promise.all([favCards(PICKL),Promise.all(L.map(async s=>{const D=await B.data(s);const G=await Promise.all([B.addDays(day,-1),day,B.addDays(day,1)].map(d=>B.scoreboard(s,d).catch(()=>[])));return G.flat().filter(g=>g.h&&g.a&&(by[s].includes(String(g.h.id))||by[s].includes(String(g.a.id)))).map(g=>({s,g,D}))})),mine.length?B.data('stories'):null]);
 const seen=new Set(),G=boards.flat().filter(x=>!seen.has(x.s+x.g.id)&&seen.add(x.s+x.g.id)).sort((a,b)=>(a.g.state==='in'?0:a.g.state==='pre'?1:2)-(b.g.state==='in'?0:b.g.state==='pre'?1:2)||new Date(a.g.date)-new Date(b.g.date));
 if(G.some(x=>x.g.state==='in')){clearTimeout(st.timer);const req=st.req;st.timer=setTimeout(()=>{if(req===st.req&&!document.hidden&&document.body.dataset.tab==='hub')B.refresh()},30000)}
 const news=(S&&S.stories||[]).filter(x=>(by[x.sport]||[]).some(id=>String(x.team)===id||(x.teams||[]).map(String).includes(id))).sort((a,b)=>new Date(b.first||b.at)-new Date(a.first||a.at)).slice(0,20);
 const lg=st.favl&&PICKL.includes(st.favl)?st.favl:L[0]||'nfl',D=await B.data(lg),q=(st.favq||'').toLowerCase();
 const T=(D&&D.order||[]).map(id=>[id,D.teams[id]]).filter(([,m])=>m&&(!q||(m.n||'').toLowerCase().includes(q))).sort((a,b)=>SP[lg].coll&&!q?0:(a[1].n||'').localeCompare(b[1].n||'')).slice(0,SP[lg].coll&&!q?48:400);
 setTimeout(()=>{const i=$('favq');if(i)i.oninput=()=>{st.favq=i.value;clearTimeout(st.favt);st.favt=setTimeout(()=>B.render.fav().then(h=>{$('hubbody').innerHTML=h;const j=$('favq');j.focus();j.setSelectionRange(j.value.length,j.value.length)}),250)}},0);
 return `<div class="bday"><h2>Your favorites</h2><span class="bmut">Scores, chances and stories for the teams and players you follow</span></div>${mine.length||o.p.length?'':'<div class="panel favhi"><h3>Follow your teams</h3><p>Pick them below. Their scores, chances and stories then come together on this page, and first on the front page. It is saved on this device, and in your account if you sign in.</p></div>'}
 ${G.length?`<h3 class="nfh">Games</h3><div class="sglist">${G.map(x=>B.gameCard(x.s,x.g,x.D)).join('')}</div>`:''}
 ${cards?`<h3 class="nfh">Your teams and players</h3><div class="fvgrid">${cards}</div>`:''}
 ${news.length?`<h3 class="nfh">Stories about your teams</h3><div class="nlist">${news.map(x=>B.storyRow(x)).join('')}</div>`:''}
 <h3 class="nfh">Add or remove teams</h3><div class="pills favl">${PICKL.map(s=>`<button type="button" class="${s===lg?'on':''}" onclick="BFS.st.favl='${s}';BFS.st.favq='';BFS.refresh()">${E(SPS(s))}</button>`).join('')}</div>
 <input id="favq" class="favq" type="search" placeholder="Find a team by name" aria-label="Find a team" value="${E(st.favq||'')}">
 <div class="favg">${T.map(([id,m])=>{const k=`${lg}:${id}`;return `<div class="favt"><a href="#team/${lg}/${E(id)}">${B.logo(m.logo,m.ab)}<span><b>${E(m.s||m.n)}</b><small>${E(m.rec||'')}</small></span></a>${starBtn('t',k,m.n)}</div>`}).join('')||'<p class="bmut">No team by that name.</p>'}</div>${SP[lg].coll&&!q?`<p class="bmut">The top 48 are shown. Type a name to find any other school.</p>`:''}`};
})();

// ---------------------------------------------------------------- customize the home page
(()=>{const SPN=[['nfl','NFL'],['nba','NBA'],['nhl','NHL'],['mlb','MLB'],['soccer','Soccer'],['wnba','WNBA'],['ncaaf','College football'],['ncaam','College hoops'],['mma','UFC'],['boxing','Boxing']];
 const SEC=[['scores','Live scores strip'],['top','Top stories'],['latest','Latest from BFS'],['heads','Headlines from around the leagues'],['side','Side panels (No. 1 teams, trending)']];
 const KN=[['perf','Big games (insane performances)'],['preview','Previews, upsets and fight recaps'],['power','Rankings, polls and the season (standings tiers, stat and award races)'],['analysis','Analysis (luck, streaks, projections)'],['fantasy','Fantasy (player form, NFL fantasy articles)']];
 function open(){const P=BFS.homePrefs(),on=s=>!P.sports||P.sports.includes(s);
  BFS.ov(`<h2>Customize your home</h2><p class="bmut">Pick what your home page shows. This is saved on this device.</p>
  <h3>Sports</h3><div class="hcsp">${SPN.map(([k,n])=>`<label class="hcchip"><input type="checkbox" data-hs="${k}"${on(k)?' checked':''}><span>${n}</span></label>`).join('')}</div>
  <h3>Sections</h3><div class="hclist">${SEC.map(([k,n])=>`<label class="hcrow"><span>${n}</span><input type="checkbox" class="hcsw" data-hsec="${k}"${P[k]?' checked':''}></label>`).join('')}</div>
  <h3>Kinds of stories</h3><div class="hclist">${KN.map(([k,n])=>`<label class="hcrow"><span>${n}</span><input type="checkbox" class="hcsw" data-hk="${k}"${P.kinds[k]!==0?' checked':''}></label>`).join('')}</div>
  <div class="pgbtns"><button class="btn" type="button" data-hcsave>Save</button><button class="ghost" type="button" data-hcreset>Reset to everything</button></div>`,'story')}
 document.addEventListener('click',e=>{if(e.target.closest('[data-homecust]')){e.preventDefault();open();return}
  if(e.target.closest('[data-hcreset]')){try{localStorage.removeItem('bfs_home')}catch(x){}BFS.closeOv();BFS.refresh();return}
  if(e.target.closest('[data-hcsave]')){const box=document.getElementById('bfsovc');const sp=[...box.querySelectorAll('[data-hs]')].filter(x=>x.checked).map(x=>x.dataset.hs);
   const P={sports:sp.length===SPN.length||!sp.length?null:sp,kinds:{}};box.querySelectorAll('[data-hsec]').forEach(x=>P[x.dataset.hsec]=x.checked?1:0);box.querySelectorAll('[data-hk]').forEach(x=>P.kinds[x.dataset.hk]=x.checked?1:0);
   try{localStorage.setItem('bfs_home',JSON.stringify(P))}catch(x){}BFS.closeOv();if(window.toast)toast('Home page saved','ok');BFS.refresh()}})})();
