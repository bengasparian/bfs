/* BFS tools: playoff odds with a season you can play out yourself, any two teams side by side, the injury report, table downloads and
   calendar files. The simulator is bfs_sim.js (tested on past seasons by research/sim_bt.py; TEST below is what that test found). */
(()=>{
const B=BFS,SP=B.SP,E=BFSC.esc,st=B.st,$=id=>document.getElementById(id),sg=BFSC.sgn;
const ODDS=['nba','nhl','nfl','mlb','wnba'],INJ=['nfl','nba','nhl','mlb','wnba'];
const lg=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}},ls=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const T0=Date.UTC(2000,0,1),dt=t=>new Date(T0+t*864e5),day=t=>dt(t).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
const ago=iso=>{const m=(Date.now()-new Date(iso))/6e4;return m<60?Math.max(1,Math.round(m))+' min ago':m<2880?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'};
const head=(t,sub)=>`<div class="bday"><h2>${t}</h2>${sub?`<span class="bmut">${sub}</span>`:''}</div>`;
const lgo=m=>B.logo(m.logo,m.ab),nm=m=>m.s||m.n||m.ab;
/* a chance as people read it: never a flat 0% or 100% */
const pct=p=>p==null?'–':p>.99?'&gt;99%':p<.01?'&lt;1%':Math.round(100*p)+'%';
const heat=(p,k,c)=>`<td class="odc${c?' '+c:''}" style="--o:${Math.round(100*Math.min(1,p*(k||1)))}%" data-v="${(100*p).toFixed(2)}">${pct(p)}</td>`;
/*TEST*/const TEST={"nfl":{"y":[2020,2025],"n":6,"c":[[0.028,0.013,156],[0.19,0.268,97],[0.399,0.416,77],[0.614,0.579,76],[0.803,0.753,77],[0.967,0.968,93]],"b":[0.1332,0.1875]},"nba":{"y":[2021,2026],"n":6,"c":[[0.016,0.024,126],[0.203,0.2,65],[0.418,0.455,55],[0.598,0.603,58],[0.793,0.753,81],[0.974,0.974,155]],"b":[0.1078,0.1248]},"nhl":{"y":[2015,2026],"n":10,"c":[[0.024,0.023,222],[0.205,0.191,141],[0.404,0.438,96],[0.603,0.574,94],[0.81,0.8,140],[0.975,0.988,243]],"b":[0.1065,0.2051]},"mlb":{"y":[2022,2026],"n":5,"c":[[0.025,0.02,150],[0.19,0.284,74],[0.391,0.327,55],[0.609,0.717,46],[0.799,0.667,51],[0.973,0.959,74]],"b":[0.123,0.1733]},"wnba":{"y":[2016,2026],"n":9,"c":[[0.027,0.018,56],[0.185,0.121,33],[0.404,0.304,23],[0.596,0.606,33],[0.816,0.863,51],[0.984,1.0,140]],"b":[0.064,0.1027]}};/*END*/      // written from research/results_sim.json

// ---------------------------------------------------------------- running the simulator (in the background when the browser can)
let WK=null,JOB=0;const WAIT={};
function run(sport,D,o){
 const d={teams:{},games:(D.games||[]).filter(g=>!g[7]).map(g=>[0,0,g[2],g[3],g[4],g[5],0,0]),rest:D.rest||[],model:{s:D.model.s,hfa:D.model.hfa}};
 for(const t in D.teams){const m=D.teams[t];d.teams[t]={P:m.P,w:m.w,l:m.l,t:m.t,otl:m.otl,conf:m.conf}}
 return new Promise(ok=>{const here=()=>setTimeout(()=>ok(BFSSIM.sim(sport,d,o)),20);
  try{if(!WK){WK=new Worker(URL.createObjectURL(new Blob([`const S=(${BFSSIM.src})();onmessage=e=>{const [i,s,d,o]=e.data;postMessage([i,S.sim(s,d,o)])}`],{type:'text/javascript'})));WK.onmessage=e=>{const f=WAIT[e.data[0]];delete WAIT[e.data[0]];if(f)f(e.data[1])};WK.onerror=()=>{WK=0;Object.keys(WAIT).forEach(k=>{WAIT[k](null);delete WAIT[k]})}}
   const i=++JOB;WAIT[i]=r=>r?ok(r):here();WK.postMessage([i,sport,d,o])}catch(e){WK=0;here()}})}
const BASE={};
async function base(sport,D){const k=sport+D.at;if(!BASE[k]){const m=(D.rest||[]).length?(D.rest.filter(r=>r[0]<D.rest[0][0]+8).length):0;BASE[k]=run(sport,D,{n:4000,watch:Math.min(120,m)})}return BASE[k]}

// ---------------------------------------------------------------- Playoff odds
const PK=s=>'bfs_picks_'+s,gk=r=>r[1]+'|'+r[2]+'|'+r[0];
const q0=s=>{const S=st.od||(st.od={});return S[s]||(S[s]={cf:'',team:'',days:3,all:false})};
const LAB={nba:{in:'Playoffs',bye:'Top 6',byt:'Straight into the playoffs, no play-in'},nhl:{in:'Playoffs'},nfl:{in:'Playoffs',bye:'No. 1',byt:'The No. 1 seed: a week off and home games'},mlb:{in:'Playoffs',bye:'Bye',byt:'A top-two seed: skips the wild card round'},wnba:{in:'Playoffs',bye:'No. 1',byt:'The best record in the league'}};
const FMT={nba:"The top six in each conference are in. Teams seven to ten play the play-in for the last two places. Every series is best of seven.",
 nhl:"The top three in each division are in, plus the next two in each conference (wild cards). A win is 2 points, a loss after 60 minutes 1. Every series is best of seven.",
 nfl:"Four division winners and three wild cards in each conference. The No. 1 seed skips the first round. One game a round, at the better seed, and a neutral field for the Super Bowl.",
 mlb:"Three division winners and three wild cards in each league. The top two seeds skip the best-of-three wild card round. Then best of five, seven and seven.",
 wnba:"The eight best records are in, whatever the conference. Best of three, then five, then seven."};
function how(sport,D){const t=TEST[sport];
 return `<details class="panel bexp"><summary><b>How these odds work, and how accurate they are</b></summary>
 <p><b>What it does.</b> BFS plays the rest of the season 4,000 times. For every game left, a computer draws a winner using BFS's win chance for that game, so a 70% favorite wins about 7 times in 10. Then it works out who gets in and plays the playoffs, series by series. A 40% chance means the team made it in about 1,600 of the 4,000 seasons.</p>
 <p><b>The win chance</b> comes from the gap between the two teams' <a href="#s/${sport}/power">BFS Power</a> plus the home edge. In each simulated season every team is also made a bit better or worse than its rating, because no rating is exactly right.</p>
 <p><b>The format.</b> ${FMT[sport]} Ties in the standings go to the head-to-head record, then the conference record, then a coin flip. The leagues have longer lists of tiebreakers, so a tie on the last day can come out differently.</p>
 ${t?`<p><b>How it did on past seasons.</b> The same simulator was run at a quarter, half and three quarters of ${t.n} past ${E(SP[sport].n)} seasons (${t.y[0]} to ${t.y[1]}), using only what was known on that day:</p>
 <div class="btw"><table class="bxt" data-nosort><thead><tr><th>BFS said</th>${t.c.map(c=>`<th>${Math.round(100*c[0])}%</th>`).join('')}</tr></thead><tbody><tr><td>They made it</td>${t.c.map(c=>`<td>${Math.round(100*c[1])}%</td>`).join('')}</tr><tr><td class="bmut">Teams</td>${t.c.map(c=>`<td class="bmut">${c[2]}</td>`).join('')}</tr></tbody></table></div>
 <p>Good odds are honest odds: teams given a 20% chance should make it about 20% of the time. At the halfway point BFS's average error (Brier score, lower is better) was ${t.b[0].toFixed(3)}, against ${t.b[1].toFixed(3)} for simply saying "whoever is in a spot today makes it". The title chances are the least certain part: one champion a year is too few to test them as well.</p>`:''}
 <p><b>What it can't see.</b> A trade, a coming injury or a team resting its stars in the last week.</p></details>`}
const LAST={};
B.render.odds=async sport=>{
 const D=await B.data(sport);if(!D||!window.BFSSIM)return '<div class="panel">The odds are not available right now.</div>';
 if(!(D.rest||[]).length)return `${head(`${E(SP[sport].n)} playoff odds <small class="bmut">${E(D.slabel)}</small>`,'')}<div class="panel"><p>${D.state==='off'?`The ${E(D.slabel)} season is over. The odds come back by themselves when the next schedule starts.`:`Every regular season game has been played, so the playoff teams are known. BFS's chance for each playoff game is on the <a href="#s/${sport}/scores">scores page</a>.`}</p><p><button class="btn" type="button" onclick="location.hash='s/${sport}/power'">See the Power Rankings</button></p></div>${how(sport,D)}`;
 const S=q0(sport),keys=new Set(D.rest.map(gk)),saved=lg(PK(sport),{}),picks={};Object.keys(saved).forEach(k=>{if(keys.has(k))picks[k]=saved[k]});
 const np=Object.keys(picks).length,R0=await base(sport,D),R=np?await run(sport,D,{n:4000,watch:R0.games.length,picks}):R0;LAST[sport]={D,R0,R};
 const L=LAB[sport],T=D.teams,hk=sport==='nhl',cfs=[...new Set(Object.values(R.teams).map(x=>x.cf))].filter(Boolean).sort();
 const opp={};D.rest.forEach(r=>{[[r[1],r[2]],[r[2],r[1]]].forEach(([a,b])=>{if(T[a]&&T[b])(opp[a]=opp[a]||[]).push(T[b].P)})});
 const ids=Object.keys(R.teams).filter(t=>!S.cf||R.teams[t].cf===S.cf).sort((a,b)=>R.teams[b].make-R.teams[a].make||R.teams[b].w-R.teams[a].w);
 const chg=t=>{const d=Math.round(100*(R.teams[t].make-R0.teams[t].make));return np&&d?`<i class="bch ${d>0?'bxup':'bxdn'}">${d>0?'▲'+d:'▼'+-d}</i>`:''};
 const row=t=>{const x=R.teams[t],m=T[t],o=opp[t]||[],gp=m.w+m.l+(m.t||0)+(m.otl||0)+o.length;
  return `<tr class="${S.team===t?'bxme':''}"><td class="btm"><button type="button" class="odt" data-odt="${E(t)}" title="What this team needs">${lgo(m)}<span><b class="hm2">${E(m.n||m.ab)}</b><b class="sm2">${E(nm(m))}</b><small>${E(x.dv)}</small></span></button></td><td>${E(m.rec)}</td><td data-v="${x.mid}" title="80% of the simulated seasons: ${x.lo} to ${x.hi}${hk?' points':' wins'}">${hk?`${x.mid} pts`:`${Math.round(x.w)}-${Math.max(0,Math.round(gp-x.w-(m.t||0)))}`}</td>${`<td class="odc" style="--o:${Math.round(100*x.make)}%" data-v="${(100*x.make).toFixed(2)}">${pct(x.make)}${chg(t)}</td>`}${sport==='wnba'?'':heat(x.div,1,'hm')}${L.bye?heat(x.bye,1,sport==='wnba'?'':'hm'):''}${heat(x.title,2)}<td class="hm" data-v="${o.length?(o.reduce((a,b)=>a+b,0)/o.length).toFixed(3):''}">${o.length?sg(o.reduce((a,b)=>a+b,0)/o.length,hk||sport==='mlb'?2:1):'–'}</td></tr>`};
 return `${head(`${E(SP[sport].n)} playoff odds <small class="bmut">${E(D.slabel)}</small>`,`${R.left.toLocaleString()} games left · updated ${E(ago(D.at))}`)}
 ${how(sport,D)}
 ${cfs.length>1?`<div class="pills odcf"><button type="button" class="${S.cf?'':'on'}" data-odc="">Everyone</button>${cfs.map(c=>`<button type="button" class="${S.cf===c?'on':''}" data-odc="${E(c)}">${E(c)}</button>`).join('')}</div>`:''}
 ${np?`<div class="bxnote odn">These odds include your ${np} pick${np===1?'':'s'}. <button type="button" class="ghost" data-odx="clear">Clear my picks</button></div>`:''}
 <div id="odteam">${S.team&&T[S.team]?teamBox(sport,S.team):''}</div>
 <div class="bxtools"><button type="button" class="ghost" data-csv="${E(sport)}-playoff-odds">Download this table</button></div>
 <div class="btw"><table class="bxt bpow odtb"><thead><tr><th>Team</th><th>Now</th><th title="The middle of the simulated seasons">Finish</th><th title="Makes the playoffs">${L.in}</th>${sport==='wnba'?'':'<th class="hm" title="Wins its division">Division</th>'}${L.bye?`<th class="${sport==='wnba'?'':'hm'}" title="${E(L.byt)}">${L.bye}</th>`:''}<th title="Wins the title">Title</th><th class="hm" title="Average BFS Power of the opponents still to come: higher is harder">Sched left</th></tr></thead><tbody>${ids.map(row).join('')}</tbody></table></div>
 <p class="bmut bfoot">Tap a team to see which games matter most to it. Tap a column to sort.</p>
 ${big(sport)}${play(sport,picks)}`};
/* the games in the next week that move the most: how far apart a win and a loss leave each team */
const sw=g=>[g.h[0]==null||g.h[1]==null?0:g.h[0]-g.h[1],g.a[0]==null||g.a[1]==null?0:g.a[0]-g.a[1]];
function big(sport){const {D,R0}=LAST[sport],T=D.teams,G=R0.games.map(g=>({g,s:sw(g)})).filter(x=>T[x.g.r[1]]&&T[x.g.r[2]]).sort((a,b)=>Math.abs(b.s[0])+Math.abs(b.s[1])-Math.abs(a.s[0])-Math.abs(a.s[1])).slice(0,6).filter(x=>Math.abs(x.s[0])+Math.abs(x.s[1])>=.03);if(!G.length)return '';
 const side=(t,v)=>`<div class="ods">${lgo(T[t])}<b>${E(T[t].ab||nm(T[t]))}</b><span><i class="bxup">win ${pct(v[0])}</i><i class="bxdn">lose ${pct(v[1])}</i></span></div>`;
 return `<h3>The games that matter most this week</h3><p class="bmut">Each team's playoff chance with a win and with a loss.</p><div class="odb">${G.map(({g})=>`<div class="panel"><small class="bmut">${E(day(g.r[0]))}</small>${side(g.r[2],g.a)}${side(g.r[1],g.h)}</div>`).join('')}</div>`}
function teamBox(sport,t){const {D,R,R0}=LAST[sport],T=D.teams,m=T[t],x=R.teams[t],G=R0.games.filter(g=>g.r[1]===t||g.r[2]===t).slice(0,8);
 return `<div class="panel odq"><div class="bsech"><h3>${lgo(m)} ${E(m.n||m.ab)}</h3><button type="button" class="ghost" data-odt="">Close</button></div>
 <div class="bstat">${[['Playoffs',pct(x.make)],['Title',pct(x.title)],[sport==='nhl'?'Points, 8 times in 10':'Wins, 8 times in 10',`${x.lo} to ${x.hi}`]].map(a=>`<div><small>${a[0]}</small><b>${a[1]}</b></div>`).join('')}</div>
 ${G.length?`<div class="btw"><table class="bxt" data-nosort><thead><tr><th>Next games</th><th>Chance to win</th><th>With a win</th><th>With a loss</th></tr></thead><tbody>${G.map(g=>{const h=g.r[1]===t,v=h?g.h:g.a,o=T[h?g.r[2]:g.r[1]];return `<tr><td>${E(day(g.r[0]))} ${h?'vs':'at'} ${lgo(o)} ${E(o.ab||nm(o))}</td><td>${pct(h?g.p:1-g.p)}</td><td class="bxup">${pct(v[0])}</td><td class="bxdn">${pct(v[1])}</td></tr>`}).join('')}</tbody></table></div><p class="bmut">With a win, with a loss: the team's playoff chance in the simulated seasons where it won or lost that game.</p>`:'<p class="bmut">No games in the next week.</p>'}
 <p><button class="btn" type="button" onclick="location.hash='team/${sport}/${E(t)}'">Team page</button></p></div>`}
function play(sport,picks){const {D,R0}=LAST[sport],T=D.teams,S=q0(sport),mine=new Set(((lg('bfs_fav',{})||{}).t||[]).filter(k=>k.startsWith(sport+':')).map(k=>k.split(':')[1])),days={};
 let L=D.rest.filter(r=>T[r[1]]&&T[r[2]]);if(S.team)L=L.filter(r=>r[1]===S.team||r[2]===S.team);
 const P=new Map(R0.games.map(g=>[gk(g.r),g.p])),M=D.model,pr=r=>P.get(gk(r))??1/(1+Math.exp(-M.s*(T[r[1]].P-T[r[2]].P+(r[3]?0:M.hfa))));
 L.forEach(r=>(days[dt(r[0]).toLocaleDateString('en-CA')]=days[dt(r[0]).toLocaleDateString('en-CA')]||[]).push(r));const ks=Object.keys(days),sh=ks.slice(0,S.team?S.days*4:S.days);
 const b=(r,s,p)=>{const t=T[s==='h'?r[1]:r[2]],on=picks[gk(r)]===s;return `<button type="button" class="odp${on?' on':''}" aria-pressed="${on}" data-odp="${E(gk(r))}" data-s="${s}">${lgo(t)}<b>${E(t.ab||nm(t))}</b><small>${pct(p)}</small></button>`};
 return `<h3>Play it out yourself</h3><p class="bmut">Pick the winners you expect${S.team?` in the ${E(nm(T[S.team]))} games`:''} and every chance above changes with them. Tap a pick again to take it back. Your picks stay on this device.</p>
 ${sh.map(k=>`<div class="odd"><h4>${E(day(days[k][0][0]))}</h4><div class="odg">${days[k].map(r=>{const p=pr(r);return `<div class="odm${mine.has(r[1])||mine.has(r[2])?' my':''}">${b(r,'a',1-p)}<i>at</i>${b(r,'h',p)}</div>`}).join('')}</div></div>`).join('')}
 <div class="odx">${ks.length>sh.length?`<button type="button" class="ghost" data-odx="more">Show more days</button>`:''}<button type="button" class="ghost" data-odx="fav">Pick every favorite shown</button>${Object.keys(picks).length?'<button type="button" class="ghost" data-odx="clear">Clear my picks</button>':''}</div>`}
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-odc],[data-odt],[data-odp],[data-odx]');if(!t||st.view!=='odds')return;const s=st.sport,S=q0(s),d=t.dataset;
 if('odc' in d)S.cf=d.odc;
 else if('odt' in d){S.team=S.team===d.odt?'':d.odt;S.days=3;B.refresh();if(S.team)setTimeout(()=>{const x=$('odteam');if(x)x.scrollIntoView({block:'nearest',behavior:'smooth'})},400);return}
 else if('odp' in d){const P=lg(PK(s),{});if(P[d.odp]===d.s)delete P[d.odp];else P[d.odp]=d.s;ls(PK(s),P);t.classList.add('wait')}
 else if(d.odx==='more')S.days+=4;
 else if(d.odx==='clear')ls(PK(s),{});
 else if(d.odx==='fav'){const P=lg(PK(s),{});document.querySelectorAll('.odm').forEach(m=>{const [a,h]=m.querySelectorAll('.odp');if(m.querySelector('.odp.on'))return;const f=parseInt(h.textContent.replace(/^\D*/,''))>=50?h:a;P[f.dataset.odp]=f.dataset.s});ls(PK(s),P)}
 B.refresh()});

// ---------------------------------------------------------------- any two teams side by side
function wins(D,sport,a,b,home){const T=D.teams,M=D.model,g={h:{id:a},a:{id:b},neutral:!home,date:0,id:'x'};
 if(B.isSoc(sport))return B.bfsOdds3(sport,g,{...D,next:[]});const p=1/(1+Math.exp(-M.s*(T[a].P-T[b].P+(home?M.hfa:0))));return {h:p,a:1-p}}
B.showVs=async(sport,a,b)=>{
 B.ov('<div class="bload">Loading…</div>','team');const [D,PR]=await Promise.all([B.data(sport),B.data('pr_'+sport).catch(()=>null)]);if(!D||!D.teams){B.ov('<div class="panel">These teams are not available right now.</div>');return}
 const T=D.teams,O=D.order;a=T[a]?a:O[0];b=T[b]&&b!==a?b:O.find(t=>t!==a);const A=T[a],C=T[b],soc=B.isSoc(sport),post=g=>!soc&&!!g[7],dg=['nhl','mlb'].includes(sport)||soc?2:1;
 const sel=(v,o,k)=>`<select data-vs="${k}" aria-label="${k==='a'?'First':'Second'} team">${O.slice().sort((x,y)=>(T[x].n||'').localeCompare(T[y].n||'')).map(t=>`<option value="${E(t)}"${t===v?' selected':''}${t===o?' disabled':''}>${E(T[t].n||T[t].ab)}</option>`).join('')}</select>`;
 const num=v=>typeof v==='number'?v:null,R=[['BFS Power',A.P,C.P,v=>sg(v,dg)],['Power rank',A.rk,C.rk,v=>'#'+v,1],['Offense',A.off,C.off,v=>sg(v,dg)],['Defense',A.def,C.def,v=>sg(v,dg)],[soc?'Goals a match':'Scored a game',A.pf,C.pf,v=>v.toFixed(dg===2?2:1)],[soc?'Goals against a match':'Allowed a game',A.pa,C.pa,v=>v.toFixed(dg===2?2:1),1],['Schedule faced',A.sos,C.sos,v=>sg(v,dg)]].filter(r=>num(r[1])!=null&&num(r[2])!=null);
 const cell=(v,o,f,low)=>`<td class="${v!==o&&(low?v<o:v>o)?'prb':''}">${f(v)}</td>`;
 const ws=[[`On neutral ${sport==='nhl'?'ice':['nba','wnba','ncaam'].includes(sport)?'floor':'ground'}`,wins(D,sport,a,b,0)],[`At ${nm(A)}`,wins(D,sport,a,b,1)],[`At ${nm(C)}`,(x=>x&&{h:x.a,a:x.h,d:x.d})(wins(D,sport,b,a,1))]].filter(x=>x[1]);
 const res=(t,o)=>D.games.filter(g=>!post(g)&&(g[2]===t&&g[3]===o||g[3]===t&&g[2]===o)&&g[4]!=null),met=res(a,b);
 const opps=t=>{const m={};D.games.forEach(g=>{if(post(g)||g[4]==null)return;const h=g[2]===t;if(!h&&g[3]!==t)return;const o=h?g[3]:g[2],w=h?g[4]-g[5]:g[5]-g[4];(m[o]=m[o]||[0,0,0,0]);m[o][w>0?0:w<0?1:2]++;m[o][3]+=w});return m};
 const oa=opps(a),ob=opps(b),com=Object.keys(oa).filter(o=>ob[o]&&o!==a&&o!==b&&T[o]),tot=m=>com.reduce((s,o)=>s.map((x,i)=>x+m[o][i]),[0,0,0,0]),ta=tot(oa),tb=tot(ob),rc=x=>`${x[0]}-${x[1]}${x[2]?'-'+x[2]:''}`,gp=x=>x[0]+x[1]+x[2];
 const nx=(D.next||[]).find(g=>g.h===a&&g.a===b||g.h===b&&g.a===a),pl=t=>PR&&PR.players?PR.players.filter(p=>String(p.ti)===String(t)&&p.rk).sort((x,y)=>x.rk-y.rk).slice(0,4):[];const pa=pl(a),pb=pl(b);
 const ol=t=>{const p=pl(t);return `<div class="panel"><h4>${lgo(T[t])} ${E(nm(T[t]))}</h4><ol class="bmini prmini">${p.map(p=>`<li><a href="${p.e&&sport!=='epl'?`#p/${sport}/${E(p.e)}`:`#s/${sport}/pr`}"><span>${E(p.n)} <small>${E(p.p||p.g)}${p.out?' · '+E(p.out):''}</small></span><b>No. ${p.rk}</b></a></li>`).join('')}</ol></div>`};
 B.ov(`<h2 class="vsh">${E(SP[sport].s||SP[sport].n)} team comparison</h2><div class="vsp">${sel(a,b,'a')}<button type="button" class="ghost" data-vsw="1" aria-label="Swap the teams">⇄</button>${sel(b,a,'b')}</div>
 <div class="vst"><a href="#team/${sport}/${E(a)}">${B.logo(A.logo,A.ab,'tlb')}<b>${E(A.n||A.ab)}</b><small>${E(A.rec)}</small></a><span>vs</span><a href="#team/${sport}/${E(b)}">${B.logo(C.logo,C.ab,'tlb')}<b>${E(C.n||C.ab)}</b><small>${E(C.rec)}</small></a></div>
 <h3>Who wins if they play today?</h3><div class="btw"><table class="bxt" data-nosort><thead><tr><th></th><th>${E(A.ab||nm(A))}</th>${soc?'<th>Draw</th>':''}<th>${E(C.ab||nm(C))}</th></tr></thead><tbody>${ws.map(([k,p])=>`<tr><td>${E(k)}</td><td class="${p.h>p.a?'prb':''}">${pct(p.h)}</td>${soc?`<td>${pct(p.d)}</td>`:''}<td class="${p.a>p.h?'prb':''}">${pct(p.a)}</td></tr>`).join('')}</tbody></table></div>
 <p class="bmut">From the two teams' BFS Power and the usual home edge. Rest, injuries and starting pitchers count too once a real game is on the schedule.${nx&&nx.p!=null?` They play ${E(new Date(nx.date).toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'}))}: <a href="#g/${sport}/${E(nx.id)}">BFS gives ${E(nm(T[nx.p>=.5?nx.h:nx.a]))} ${pct(Math.max(nx.p,1-nx.p))}</a>.`:''}</p>
 <h3>Side by side</h3><div class="btw"><table class="bxt" data-nosort><thead><tr><th></th><th>${E(A.ab||nm(A))}</th><th>${E(C.ab||nm(C))}</th></tr></thead><tbody>${R.map(([k,x,y,f,low])=>`<tr><td>${k}</td>${cell(x,y,f,low)}${cell(y,x,f,low)}</tr>`).join('')}${A.l10?`<tr><td>Last ten</td><td>${E(A.l10)}</td><td>${E(C.l10||'')}</td></tr>`:''}${A.strk?`<tr><td>Streak</td><td>${E(A.strk)}</td><td>${E(C.strk||'')}</td></tr>`:''}</tbody></table></div>
 ${A.hist&&C.hist&&A.hist.length>2?BFSC.draw({type:'line',title:`BFS Power, ${D.slabel}`,y:'Against an average team',series:[{name:nm(A),color:A.c,pts:A.hist},{name:nm(C),color:C.c,pts:C.hist}]}):''}
 <h3>This season</h3>${met.length?`<div class="sglist">${met.map(g=>{const h=T[g[2]],w=T[g[3]];return `<a class="tmrow" href="#g/${sport}/${E(g[0])}"><span class="tmd">${E(day(g[1]))}</span><span class="btm2">${E(nm(w))} at ${E(nm(h))}</span><b class="tmr">${g[5]}-${g[4]}</b></a>`}).join('')}</div>`:'<p class="bmut">They have not met yet.</p>'}
 ${com.length>1?`<p>Against the <b>${com.length}</b> teams both have played: ${E(nm(A))} <b>${rc(ta)}</b> (${sg(ta[3]/gp(ta),1)} a game), ${E(nm(C))} <b>${rc(tb)}</b> (${sg(tb[3]/gp(tb),1)} a game).</p>`:''}
 ${pa.length&&pb.length?`<h3>Best players</h3><div class="bgrid2">${ol(a)}${ol(b)}</div><p class="bmut">Their places among all players in BFS's player rankings, right now.</p>`:''}`,'team');st.vs=[sport,a,b]};
document.addEventListener('change',e=>{const s=e.target.closest&&e.target.closest('[data-vs]');if(!s||!st.vs)return;const [sp,a,b]=st.vs;location.hash=s.dataset.vs==='a'?`vs/${sp}/${s.value}/${b}`:`vs/${sp}/${a}/${s.value}`});
document.addEventListener('click',e=>{const s=e.target.closest&&e.target.closest('[data-vsw]');if(s&&st.vs)location.hash=`vs/${st.vs[0]}/${st.vs[2]}/${st.vs[1]}`});

// ---------------------------------------------------------------- the injury report, with how good each missing player is
const FL=x=>String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f.'’]/g,'').replace(/\s+(jr|sr|ii|iii|iv)$/,'').trim();
B.render.inj=async sport=>{
 let [r,D,PR]=await Promise.all([fetch(`https://site.api.espn.com/apis/site/v2/sports/${SP[sport].e}/injuries`).then(x=>{if(!x.ok)throw new Error(x.status);return x.json()}).catch(()=>null),B.data(sport),B.data('pr_'+sport).catch(()=>null)]);
 const old=!r;      // ESPN didn't answer: the rated players who were out at BFS's last update
 if(old){const g={};((PR&&PR.players)||[]).filter(p=>p.out&&D&&D.teams[p.ti]).forEach(p=>{(g[p.ti]=g[p.ti]||[]).push({athlete:{displayName:p.n,links:[{href:'/id/'+p.e}],position:{abbreviation:p.p||p.g}},status:p.out})});r={injuries:Object.keys(g).map(id=>({id,displayName:D.teams[id].n,injuries:g[id]}))}}
 if(old&&!r.injuries.length)return `${head(`${E(SP[sport].n)} injury report`,'Live from ESPN')}<div class="panel">ESPN's injury report did not load, and none of the players BFS rates were listed as out at its last update. <button class="ghost" onclick="BFS.refresh()">Try again</button></div>`;
 const by={},ide={};((PR&&PR.players)||[]).forEach(p=>{by[FL(p.n)+'|'+(p.t||'')]=p;if(!by[FL(p.n)])by[FL(p.n)]=p;if(p.e)ide[p.e]=p});
 const T=(D&&D.teams)||{},byN={};Object.keys(T).forEach(t=>byN[(T[t].n||'').toLowerCase()]=t);const q=(st.iq||'').toLowerCase();
 const rows=(r.injuries||[]).map(x=>{const id=T[String(x.id)]?String(x.id):byN[(x.displayName||'').toLowerCase()],m=T[id]||{n:x.displayName};
  return {id,m,n:x.displayName||m.n||'',L:(x.injuries||[]).map(i=>{const a=i.athlete||{},lk=((a.links||[]).map(l=>(l.href||'').match(/\/id\/(\d+)/)).find(Boolean)||[])[1]||a.id,p=ide[lk]||by[FL(a.displayName)+'|'+(m.ab||'')]||null,d=i.details||{};
   return {n:a.displayName||'',id:lk,pos:(a.position||{}).abbreviation||'',s:i.status||(i.type&&i.type.description)||'',w:[d.side&&!/not specified/i.test(d.side)?d.side:'',d.type,d.detail&&!/not specified/i.test(d.detail)?d.detail:''].filter(Boolean).join(' '),ret:d.returnDate,at:i.date,p}}).filter(i=>i.n)}}).filter(x=>x.L.length);
 const out=i=>/out|injured reserve|\bir\b|-day|suspen/i.test(i.s)&&!/day-to-day/i.test(i.s),all=rows.flatMap(t=>t.L.map(i=>({...i,t})));
 const top=all.filter(i=>i.p&&i.p.rk&&out(i)).sort((a,b)=>a.p.rk-b.p.rk).slice(0,10);
 const link=i=>i.id?`<a href="#p/${sport}/${E(i.id)}">${E(i.n)}</a>`:E(i.n),when=i=>i.ret&&new Date(i.ret)>Date.now()?new Date(i.ret+'T12:00').toLocaleDateString(undefined,{month:'short',day:'numeric'}):'';
 const F=rows.map(t=>({...t,L:t.L.filter(i=>!q||i.n.toLowerCase().includes(q)||t.n.toLowerCase().includes(q)).sort((a,b)=>((a.p||{}).rk||1e9)-((b.p||{}).rk||1e9))})).filter(t=>t.L.length).sort((a,b)=>a.n.localeCompare(b.n));
 setTimeout(()=>{const i=$('injq');if(i)i.oninput=()=>{st.iq=i.value;clearTimeout(st.iqt);st.iqt=setTimeout(()=>B.render.inj(sport).then(h=>{$('hubbody').innerHTML=h;const j=$('injq');if(j){j.focus();j.setSelectionRange(j.value.length,j.value.length)}}),250)}},0);
 return `${head(`${E(SP[sport].n)} injury report`,old?'Ranked players who were out at the last update · the number is where BFS ranks the player in the league':'Live from ESPN · the number is where BFS ranks the player in the league')}
 ${old?`<div class="panel">ESPN's live report did not load, so this is BFS's last check. <button class="ghost" onclick="BFS.refresh()">Try again</button></div>`:''} ${top.length&&!q?`<div class="panel"><h3>The biggest absences</h3><ol class="bmini prmini">${top.map(i=>`<li><a href="${i.id?`#p/${sport}/${E(i.id)}`:'#s/'+sport+'/pr'}">${lgo(i.t.m)}<span>${E(i.n)} <small>${E([i.pos,i.w,i.s,when(i)&&'back about '+when(i)].filter(Boolean).join(' · '))}</small></span><b>No. ${i.p.rk}</b></a></li>`).join('')}</ol><p class="bmut">The best players listed as out, by their place in <a href="#s/${sport}/pr">BFS's player rankings</a>.</p></div>`:''}
 <div class="bfilt"><input id="injq" class="find" type="search" placeholder="Find a player or team" autocomplete="off" aria-label="Find a player or team" value="${E(st.iq||'')}"><span class="bmut">${all.length} players listed</span></div>
 <div class="bgrid2">${F.map(t=>`<div class="panel"><h3>${lgo(t.m)} ${t.id?`<a href="#team/${sport}/${E(t.id)}">${E(t.n)}</a>`:E(t.n)} <small class="bmut">${t.L.length}</small></h3><div class="btw"><table class="bxt"><thead><tr><th>Player</th><th>Status</th><th>Injury</th><th title="ESPN's expected return">Back</th><th title="Where BFS ranks the player among everyone in the league">BFS rank</th></tr></thead><tbody>${t.L.map(i=>`<tr><td>${link(i)} <small class="bmut">${E(i.pos)}</small></td><td class="${out(i)?'bxl':''}">${E(i.s)}</td><td class="injw">${E(i.w||'–')}</td><td data-v="${E(i.ret||'')}">${E(when(i)||'–')}</td><td>${i.p&&i.p.rk||'–'}</td></tr>`).join('')}</tbody></table></div></div>`).join('')||'<div class="panel">Nobody matches that.</div>'}</div>`};

// ---------------------------------------------------------------- downloads: any table as a spreadsheet file, a team's games as a calendar file
const save=(name,text,type)=>{const a=document.createElement('a'),u=URL.createObjectURL(new Blob([text],{type}));a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)};
const csv=t=>[...t.rows].map(r=>[...r.cells].map(c=>{const x=c.cloneNode(true);x.querySelectorAll('.bch,.sm2,.tlx,svg,script,input').forEach(n=>n.remove());x.querySelectorAll('small').forEach(n=>{n.textContent=' ('+n.textContent.trim()+')'});let s=x.innerText!==undefined?x.textContent:'';s=s.replace(/\s+/g,' ').replace('−','-').trim();if(/^[=+@]/.test(s)&&isNaN(+s))s="'"+s;return /[",\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s}).join(',')).join('\r\n');
const icsT=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d+/,''),esc=s=>String(s).replace(/([,;\\])/g,'\\$1');
B.teamCal=async(sport,id)=>{const D=await B.data(sport),T=D.teams,m=T[id],now=Date.now(),L=[],seen=[];
 (D.next||[]).filter(g=>(g.h===id||g.a===id)&&new Date(g.date)>now).forEach(g=>{L.push([new Date(g.date),g.h,g.a,g.tv]);seen.push(+new Date(g.date))});
 (D.rest||[]).filter(r=>(r[1]===id||r[2]===id)&&dt(r[0])>now).forEach(r=>{const d=dt(r[0]);if(seen.some(x=>Math.abs(x-d)<432e5))return;L.push([new Date(Math.round(+d/3e5)*3e5),r[1],r[2]])});if(!L.length)return false;
 const len={nfl:3.25,ncaaf:3.5,mlb:3,nhl:2.75}[sport]||2.5;
 save(`${(nm(m)||'team').toLowerCase().replace(/[^a-z0-9]+/g,'-')}-games.ics`,['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//BFS//Games//EN',...L.sort((a,b)=>a[0]-b[0]).flatMap(([d,h,a,tv],i)=>['BEGIN:VEVENT',`UID:bfs-${sport}-${h}-${a}-${+d}@bfs`,`DTSTAMP:${icsT(new Date())}`,`DTSTART:${icsT(d)}`,`DTEND:${icsT(new Date(+d+len*36e5))}`,`SUMMARY:${esc(nm(T[a]||{ab:a})+' at '+nm(T[h]||{ab:h}))}`,...(tv?[`DESCRIPTION:${esc('TV: '+tv)}`]:[]),'END:VEVENT']),'END:VCALENDAR'].join('\r\n'),'text/calendar');return L.length};
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-csv],[data-cal]');if(!b)return;
 if(b.dataset.cal){const [s,t]=b.dataset.cal.split('|'),n=await B.teamCal(s,t);b.textContent=n?`${n} game${n===1?'':'s'} saved`:'No games to add yet';return}
 let x=b.closest('.bxtools')||b,t=null;while(x&&!t){x=x.nextElementSibling;t=x&&(x.matches('table')?x:x.querySelector('table'))}if(t){save(`bfs-${b.dataset.csv}-${new Date().toLocaleDateString('en-CA')}.csv`,'\ufeff'+csv(t),'text/csv');b.textContent='Saved'}});

// ---------------------------------------------------------------- answers for the search bot: "what are the Knicks' playoff odds?"
const q1=B.quickAnswer;B.quickAnswer=async q=>{try{if(/(playoff|postseason|make the playoffs|title|championship|super bowl|stanley cup|world series).*(odds|chance|probab|likely)|(odds|chance|probab|likely).*(playoff|postseason|title|championship|super bowl|stanley cup|world series)/i.test(q)){const lo=' '+q.toLowerCase().replace(/[’']s?\b/g,'').replace(/[^a-z0-9 ]/g,' ')+' ';
  for(const s of ODDS){const D=await B.data(s);if(!D||!(D.rest||[]).length)continue;const t=Object.keys(D.teams).find(t=>{const m=D.teams[t],a=(m.s||'').toLowerCase(),n=(m.n||'').toLowerCase();return a.length>2&&lo.includes(' '+a+' ')||n.length>4&&lo.includes(' '+n+' ')});if(!t)continue;
   const R=await base(s,D),x=R.teams[t],m=D.teams[t];return {html:`<p><b>${E(m.n)}</b> (${E(m.rec)}): <b>${pct(x.make)}</b> to make the playoffs and <b>${pct(x.title)}</b> to win the title, from 4,000 simulated seasons.</p><p class="m">Middle finish: ${s==='nhl'?`${x.mid} points`:`${Math.round(x.w)} wins`}. <a href="#s/${s}/odds">All ${E(SP[s].n)} odds, and play it out yourself</a></p>`,ok:true,intent:'odds',voiced:1}}}}catch(e){console.warn('BFS odds answer',e)}return q1?q1(q):null};
B.ODDS=ODDS;B.INJ=INJ;
})();
