/* BFS player power rankings (data/pr_<sport>.json, made by sports/pranks.py): how good each player is, overall and by position,
   right now and this season alone, with sorting, filters and side-by-side comparison. Also: every stats table on the site sorts
   when you tap a column heading. */
(()=>{
const B=BFS,SP=B.SP,E=BFSC.esc,st=B.st,$=id=>document.getElementById(id);
const HAS=B.PRANKS=['nfl','nba','nhl','mlb','wnba','ncaaf','ncaam','epl'];
const Q=st.pr||(st.pr={}),q0=s=>Q[s]||(Q[s]={g:'',now:1,q:'',tm:'',sort:null,dir:-1,n:50,cmp:[]});
const img=(s,p)=>p.e&&SP[s].hs&&s!=='epl'?`https://a.espncdn.com/i/headshots/${SP[s].hs}/players/full/${p.e}.png`:'';
const face=(s,p)=>{const u=img(s,p);return `<span class="bface">${u?`<img src="${E(u)}" alt="" loading="lazy" onerror="this.remove()">`:''}<i>${E(p.n.split(' ').map(x=>x[0]).join('').slice(0,2))}</i></span>`};
const link=(s,p,h)=>p.e&&s!=='epl'?`<a href="#p/${s}/${E(p.e)}">${h}</a>`:h;
const fmtv=(v,c)=>v==null?'–':typeof v==='string'?E(v):c.d===3?(v<1&&v>=0?v.toFixed(3).slice(1):v.toFixed(3)):(+v).toFixed(c.d);
const tier=o=>o>=88?'t1':o>=82?'t2':o>=76?'t3':o>=70?'t4':'t5';
const LOW=/^(int|bp|mt|xwa|xer|ga|sv0)$/;      // columns where lower is better: the first tap shows the lowest
const one=(J,g)=>(J.groups.find(x=>x.k===g)||{}).n||g;
const side=(J,g)=>J.sides&&J.sides[g];
const inG=(J,p,g)=>!g||p.g===g||(side(J,g)||[]).includes(p.g);
function cols(J,g,L){const gs=new Set(g?(side(J,g)||[g]):J.groups.filter(x=>x.ov).map(x=>x.k));
 return J.cols.map((c,i)=>({...c,i})).filter(c=>{if(!g&&c.g&&!side(J,c.g))return false;
  if(c.g){const ok=side(J,c.g)||c.g.split(',').flatMap(x=>x.length>1&&!J.groups.some(y=>y.k===x)?x.split(''):[x]);if(![...gs].some(x=>ok.includes(x)))return false}
  return L.some(p=>p.st[c.i]!=null)})}
const SEAS=(s,y)=>['nba','nhl','ncaam','epl'].includes(s)?`${y-1}-${String(y).slice(2)}`:String(y);
const WHY={
 nba:J=>`<p>Two kinds of evidence go in. <b>The box score</b> (a statistical plus/minus and Box Plus/Minus: scoring, efficiency, rebounds, passing, steals, blocks) and <b>the scoreboard</b> (RAPM: how many points better his team is with him on the floor, after accounting for the other nine players). The mix was chosen on 2012–2019 seasons and tested on 2020–2026: adding up each team's players, rated only from earlier seasons, called that team's point margin with a correlation of 0.79, against 0.53 for simply assuming every team repeats its last season.</p>`,
 wnba:J=>`<p><b>Box Plus/Minus</b>: scoring, efficiency, rebounds, passing, steals and blocks turned into points per 100 possessions. On/off data was tested too; with a 40-odd game season it added nothing, so it is out. Teams added up from their players' earlier seasons matched the real point margins of 2021–2026 with a correlation of 0.81.</p>`,
 ncaam:J=>`<p><b>Box Plus/Minus</b>, measured from the average at each position (college box scores flatter big men), plus <b>how strong his team is</b> and <b>how much his coach plays him</b>. Tested on 2022–2026: rosters rated only from earlier seasons matched the teams' real strength with a correlation of 0.87. The list shows the top ${J.players.length}. Freshmen start from an average newcomer and earn their rating as they play.</p>`,
 nhl:J=>`<p>For skaters, every five-on-five shift of the season goes into one calculation that separates each player from his teammates and opponents. It gives an <b>attack</b> number (expected goals his team creates because of him) and a <b>defense</b> number (expected goals he prevents). <b>Finishing</b>, first assists and power-play scoring are added. Teams built from their skaters' earlier seasons matched the goal difference of 2022–2026 with a correlation of 0.66, against 0.61 for repeating last season. <b>Goalies</b> are rated on goals saved above what an average goalie would allow on the same shots. That number moves a lot from year to year for everyone, so goalies' ratings stay closer together.</p>`,
 mlb:J=>`<p><b>Hitters</b>: what they did (weighted on-base average), what their contact, walks and strikeouts were worth (expected wOBA), runs saved in the field and by pitch framing, and how demanding their position is. <b>Pitchers</b>: strikeouts, home runs and the quality of contact they allow. Relievers are held to a slightly higher bar, because facing hitters only once a game is easier.</p>`,
 nfl:J=>`<p>Every position gets its own mix of what repeats from season to season. <b>Quarterbacks</b>: expected points added per play, passing and running. <b>Running backs</b>: half the results of their plays, half what they did themselves (yards after contact, broken tackles, receiving). <b>Receivers and tight ends</b>: value, yards and first downs per snap. <b>Pass rushers and interior linemen</b>: pressures, sacks and tackles for loss per snap. <b>Linebackers, corners and safeties</b>: coverage, passes defended, pressures, tackles for loss and missed tackles.</p><p><b>What free data can't see:</b> offensive linemen have no public individual numbers that can be tested, so BFS doesn't rank them rather than guess. Coverage and linebacker numbers barely repeat from one season to the next, so those ratings are held close to average on purpose. Kickers are ranked only against each other.</p>`,
 ncaaf:J=>`<p><b>Offense</b>: expected points added, adjusted for each defense faced, plus yards. <b>Defense</b>: sacks, tackles for loss, passes defended, interceptions, hurries and tackles per game, adjusted for the offenses faced and for how strong the player's own team is (players who transferred to stronger teams put up smaller numbers, and BFS measured by how much). Top 120 at each position. Offensive linemen have no individual numbers to rank.</p>`,
 epl:J=>`<p>Everything per 90 minutes: the Premier League's <b>bonus points score</b> (about 30 kinds of tracked actions, good and bad), <b>expected goals and assists</b>, and for goalkeepers the goals they prevented. Only four seasons of this data exist, so the test is small. The other soccer leagues have no open player data this detailed, so BFS doesn't rank their players.</p>`};
const TESTP=(s,J)=>{const T=J.test&&J.test.pos;if(!T||T.ALL)return '';const N={BAT:'Hitters',PIT:'Pitchers'};
 return `<div class="btw"><table class="bxt"><thead><tr><th>Position</th><th>BFS rating</th><th>Last season's numbers alone</th><th class="hm">Player-seasons</th></tr></thead><tbody>${Object.entries(T).map(([g,t])=>`<tr><td>${E(N[g]||one(J,g))}</td><td><b>${t.r==null?'none':t.r.toFixed(2)}</b></td><td>${t.last==null?'–':t.last.toFixed(2)}</td><td class="hm">${t.n.toLocaleString()}</td></tr>`).join('')}</tbody></table></div><p class="bmut">Correlation with what players then did in ${(Object.values(T)[0].seasons||[]).join(' to ')}, seasons the settings were not chosen on (1 = perfect, 0 = no better than guessing). One season is noisy, so even a perfect rating would not reach 1.</p>`};
function how(s,J){return `<details class="panel bexp"><summary><b>How these ratings work, and how accurate they are</b></summary>
 <p><b>What it measures:</b> how well a player plays per minute, snap or plate appearance, not his contract, fantasy points or trade value. <b>Right now</b> uses this season in full and earlier seasons with less weight, and pulls players with little playing time toward an ordinary part-timer. An injured star keeps his place and is marked. <b>This season</b> uses ${E(SEAS(s,J.season))} alone.</p>
 <p><b>The number:</b> 72 is an average regular${s==='nba'||s==='wnba'||s==='ncaam'?'':' at his position'}. About 80 is one step (a standard deviation) better, 86 two steps, 91 three. ${s==='nba'||s==='wnba'||s==='ncaam'?'Every position is on one scale.':'The overall list compares how far each player stands above the regulars at his own position, so a great center and a great shortstop can be compared fairly.'} Where the data says little about a position, its ratings stay near 72.</p>
 ${WHY[s]?WHY[s](J):''}${TESTP(s,J)}</details>`}
const RB=(o)=>o==null?'<span class="prv t0">–</span>':`<span class="prv ${tier(o)}">${o.toFixed(1)}</span>`;
function cmpBox(s,J,C){if(!C.length)return '';if(C.length===1)return `<div class="panel prcmp"><p class="bmut">${E(C[0].n)} is picked. Tick one more player to compare them side by side (up to four).</p></div>`;
 const cs=J.cols.map((c,i)=>({...c,i})).filter(c=>C.filter(p=>p.st[c.i]!=null).length>1);
 const row=(lab,vs,f,low,tip)=>{const n=vs.filter(v=>typeof v==='number');const b=n.length>1?(low?Math.min(...n):Math.max(...n)):null;return `<tr><td title="${E(tip||'')}">${E(lab)}</td>${vs.map(v=>`<td class="${v===b&&n.some(x=>x!==b)?'prb':''}">${f(v)}</td>`).join('')}</tr>`};
 return `<div class="panel prcmp"><div class="bsech"><h3>Side by side</h3><button class="ghost" type="button" data-prx="clear">Clear</button></div><div class="btw"><table class="bxt" data-nosort><thead><tr><th></th>${C.map(p=>`<th>${face(s,p)}<b>${link(s,p,E(p.n))}</b><small>${E([p.t,p.p||p.g].filter(Boolean).join(' · '))}</small><button class="prrm" type="button" data-prc="${E(p.i)}" aria-label="Remove ${E(p.n)}">×</button></th>`).join('')}</tr></thead><tbody>
 ${row('Right now',C.map(p=>p.o),v=>RB(v))}${row('This season',C.map(p=>p.s),v=>RB(v))}${row('Overall rank',C.map(p=>p.rk),v=>v==null?'–':'#'+v,1)}${row('Position rank',C.map(p=>p.rp),v=>v==null?'–':'#'+v,1)}
 ${cs.map(c=>row(c.n,C.map(p=>p.st[c.i]),v=>fmtv(v,c),LOW.test(c.k),c.t)).join('')}</tbody></table></div></div>`}
B.render.pr=async sport=>{
 if(sport==='all'){const Js=await Promise.all(HAS.map(s=>B.data('pr_'+s)));
  return `<div class="bday"><h2>Player Power Rankings</h2><span class="bmut">The best player in every sport right now</span></div><div class="bgrid2">${HAS.map((s,i)=>{const J=Js[i];if(!J)return '';return `<div class="panel"><h3><a href="#s/${s}/pr">${E(SP[s].n)}</a></h3><ol class="bmini prmini">${J.players.filter(p=>p.rk).slice(0,10).map(p=>`<li>${p.e&&s!=='epl'?`<a href="#p/${s}/${E(p.e)}">`:`<a href="#s/${s}/pr">`}${face(s,p)}<span>${E(p.n)} <small>${E([p.t,p.p||p.g].filter(Boolean).join(' · '))}</small></span>${RB(p.o)}</a></li>`).join('')}</ol><a class="bmore" href="#s/${s}/pr">Full list and every position →</a></div>`}).join('')}</div>`}
 const J=await B.data('pr_'+sport);if(!J)return `<div class="panel">BFS has no player rankings for the ${E(SP[sport].n)}${HAS.includes(sport)?' right now. They come back with the next data update.':': there is no open player data good enough to rank them fairly.'}</div>`;
 const D=await B.data(sport),T=(D&&D.teams)||{},S=q0(sport),R=S.now;
 let L=J.players.filter(p=>S.g?inG(J,p,S.g):p.rk);if(!R)L=L.filter(p=>p.s!=null);
 const rank=p=>S.g&&!side(J,S.g)?(R?p.rp:p.rps):(R?p.rk:p.rks);
 const base=(a,b)=>(R?b.o-a.o:b.s-a.s)||(rank(a)||1e9)-(rank(b)||1e9);L=L.slice().sort(base);const pos=new Map(L.map((p,i)=>[p.i+p.g,i+1]));
 const C=cols(J,S.g,L),tms=[...new Set(L.map(p=>p.t).filter(Boolean))].sort(),qq=S.q.toLowerCase();
 if(S.tm)L=L.filter(p=>p.t===S.tm);if(qq)L=L.filter(p=>p.n.toLowerCase().includes(qq)||(p.t||'').toLowerCase()===qq||(p.ti&&T[p.ti]&&(T[p.ti].n||'').toLowerCase().includes(qq)));
 if(S.sort!=null){const c=J.cols.findIndex(c=>c.k===S.sort),get=S.sort==='o'?p=>p.o:S.sort==='s'?p=>p.s:S.sort==='age'?p=>p.age:p=>p.st[c];L=L.slice().sort((a,b)=>{const x=get(a),y=get(b);return x==null&&y==null?0:x==null?1:y==null?-1:(x-y)*S.dir||base(a,b)})}
 const N=L.length,V=L.slice(0,S.n),cmp=S.cmp.map(i=>J.players.find(p=>p.i===i)).filter(Boolean);
 const th=(k,n,t,cl)=>`<th class="${cl||''}${S.sort===k?' prs':''}" aria-sort="${S.sort===k?(S.dir<0?'descending':'ascending'):'none'}"><button type="button" data-prs="${k}" title="${E(t||'')}">${E(n)}${S.sort===k?(S.dir<0?' ▾':' ▴'):''}</button></th>`;
 const gs=J.groups.slice(),sides=J.sides?[['BAT','Hitters'],['PIT','Pitchers']]:[];
 const best=S.g||S.q||S.tm||S.sort?'':`<div class="prbest">${J.groups.filter(x=>x.ov).map(x=>{const p=J.players.filter(p=>p.g===x.k&&(R?p.rp:p.rps)===1)[0];return p?`<button type="button" class="prb1" data-prg="${E(x.k)}">${face(sport,p)}<span><small>${E(x.n)}</small><b>${E(p.n)}</b></span>${RB(R?p.o:p.s)}</button>`:''}).join('')}</div>`;
 const body=V.map(p=>{const t=T[p.ti]||{},on=S.cmp.includes(p.i);
  return `<tr${on?' class="bxme"':''}><td class="bxr">${pos.get(p.i+p.g)}</td><td class="prp"><div>${face(sport,p)}<span><b>${link(sport,p,E(p.n))}</b><small>${p.ti?`<a href="#team/${sport}/${E(p.ti)}">${B.logo(t.logo,p.t)}${E(p.t)}</a>`:E(p.t)}${p.t?' · ':''}${E(p.p||p.g)}${S.g&&!side(J,S.g)||!p.rp?'':` · <span title="Rank at his position">No. ${R?p.rp:p.rps||'–'} ${E(p.g)}</span>`}${p.out?` · <b class="bxl">${E(p.out)}</b>`:''}</small></span></div></td><td>${RB(R?p.o:p.s)}</td><td>${RB(R?p.s:p.o)}</td>${C.map(c=>`<td>${fmtv(p.st[c.i],c)}</td>`).join('')}<td><label class="prck"><input type="checkbox" data-prc="${E(p.i)}"${on?' checked':''} aria-label="Compare ${E(p.n)}"></label></td></tr>`}).join('');
 return `<div class="bday"><h2>${E(SP[sport].s||SP[sport].n)} Player Power Rankings</h2><span class="bmut">Updated ${E(ago(J.at))}</span></div>
 <p class="bmut prlead">How good each player is, not what he is paid or worth in a trade. ${R?'Right now: this season counts most, past seasons count less.':`${E(SEAS(sport,J.season))} alone.`} Tap any column to sort by it.</p>
 ${how(sport,J)}${best}
 <div class="prbar"><div class="pills"><button type="button" class="${R?'on':''}" data-prn="1">Right now</button><button type="button" class="${R?'':'on'}" data-prn="0">This season</button></div>
 <div class="pills prpos"><button type="button" class="${S.g?'':'on'}" data-prg="">Overall</button>${sides.map(x=>`<button type="button" class="${S.g===x[0]?'on':''}" data-prg="${x[0]}">${x[1]}</button>`).join('')}${gs.map(x=>`<button type="button" class="${S.g===x.k?'on':''}" data-prg="${E(x.k)}" title="${E(x.n)}">${E(x.k)}</button>`).join('')}</div></div>
 <div class="bfilt"><input id="prq" class="find" type="search" placeholder="Find a player or team" autocomplete="off" value="${E(S.q)}" aria-label="Find a player or team"><select id="prt" aria-label="Team"><option value="">All teams</option>${tms.map(t=>`<option${t===S.tm?' selected':''}>${E(t)}</option>`).join('')}</select>${S.sort||S.q||S.tm||S.g?'<button class="ghost" type="button" data-prx="reset">Reset</button>':''}<span class="bmut">${N.toLocaleString()} player${N===1?'':'s'}${S.g?` · ${E(S.g==='BAT'?'hitters':S.g==='PIT'?'pitchers':one(J,S.g).toLowerCase())}`:''}</span></div>
 ${cmpBox(sport,J,cmp)}
 ${N?`<div class="btw prw"><table class="bxt prt" data-nosort><thead><tr><th>Rk</th><th>Player</th>${th(R?'o':'s',R?'Now':'Season',R?'BFS rating right now':'BFS rating, this season alone')}${th(R?'s':'o',R?'Season':'Now',R?'BFS rating, this season alone':'BFS rating right now')}${C.map(c=>th(c.k,c.n,c.t)).join('')}<th title="Tick two or more players to compare them">Compare</th></tr></thead><tbody>${body}</tbody></table></div>`:'<div class="panel">No player matches that.</div>'}
 ${N>S.n?`<button class="ghost prmore" type="button" data-prx="more">Show ${Math.min(100,N-S.n)} more</button>`:''}
 <details class="bexp"><summary>What the columns mean</summary><p>${C.map(c=>`<b>${E(c.n)}</b>: ${E(c.t)}`).join(' · ')}</p></details>`};
const ago=iso=>{const m=(Date.now()-new Date(iso))/6e4;return m<60?Math.max(1,Math.round(m))+' min ago':m<2880?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'};
async function redraw(focus){const s=st.sport,w=document.querySelector('#hubbody .prw'),x=w?w.scrollLeft:0;const h=await B.render.pr(s);if(st.view!=='pr'||st.sport!==s)return;const p=document.querySelectorAll('#hubbody details.bexp'),op=[...p].map(d=>d.open);$('hubbody').innerHTML=h;document.querySelectorAll('#hubbody details.bexp').forEach((d,i)=>{if(op[i])d.open=true});
 const w2=document.querySelector('#hubbody .prw');if(w2)w2.scrollLeft=x;if(focus){const j=$('prq');if(j){j.focus();j.setSelectionRange(j.value.length,j.value.length)}}}
let qt;document.addEventListener('input',e=>{if(e.target.id==='prq'){const S=q0(st.sport);S.q=e.target.value.trim();S.n=50;clearTimeout(qt);qt=setTimeout(()=>redraw(true),220)}});
document.addEventListener('change',e=>{const t=e.target;if(t.id==='prt'){const S=q0(st.sport);S.tm=t.value;S.n=50;redraw()}
 else if(t.dataset&&t.dataset.prc){const S=q0(st.sport),i=t.dataset.prc;if(t.checked){S.cmp=S.cmp.filter(x=>x!==i).concat(i).slice(-4)}else S.cmp=S.cmp.filter(x=>x!==i);redraw()}});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#hubbody [data-prs],#hubbody [data-prg],#hubbody [data-prn],#hubbody [data-prx],#hubbody button[data-prc]');if(!b)return;const S=q0(st.sport),d=b.dataset;
 if(d.prs!=null){if(S.sort===d.prs)S.dir=-S.dir;else{S.sort=d.prs;S.dir=LOW.test(d.prs)?1:-1}S.n=50}
 else if(d.prg!=null){S.g=d.prg;S.sort=null;S.tm='';S.n=50}
 else if(d.prn!=null){S.now=+d.prn;S.sort=null;S.n=50}
 else if(d.prc)S.cmp=S.cmp.filter(x=>x!==d.prc);
 else if(d.prx==='clear')S.cmp=[];else if(d.prx==='more')S.n+=100;else if(d.prx==='reset')Object.assign(S,{g:'',q:'',tm:'',sort:null,n:50});
 redraw()});
/* the player's place in these rankings, for his profile page */
B.prankOf=async(s,id)=>{if(!HAS.includes(s)||s==='epl')return null;const J=await B.data('pr_'+s);if(!J)return null;const L=J.players.filter(p=>String(p.e)===String(id));return L.length?{J,p:L.sort((a,b)=>b.o-a.o)[0]}:null};

// ---------------------------------------------------------------- every stats table sorts by the column you tap
const val=td=>{if(!td)return null;const t=(td.dataset&&td.dataset.v)||td.textContent.trim();if(!t||/^[–-]$/.test(t))return null;let m=t.match(/^(\d+)-(\d+)(?:-(\d+))?$/);if(m){const w=+m[1],l=+m[2],d=+(m[3]||0);return w+l+d?(w+d/2)/(w+l+d)+w/1e4:0}
 m=t.replace(/,/g,'').match(/^[#+$▲▼]?\s*([-−]?\d*\.?\d+)/);return m?parseFloat(m[1].replace('−','-')):t.toLowerCase()};
document.addEventListener('click',e=>{const th=e.target.closest&&e.target.closest('table.bxt:not([data-nosort]) thead th');if(!th||e.target.closest('button,a,input,select'))return;
 const tb=th.closest('table'),body=tb.tBodies[0];if(!body||tb.tBodies.length>1||tb.tHead.rows.length>1||!th.textContent.trim())return;const rows=[...body.rows];if(rows.length<3||rows.some(r=>[...r.cells].some(c=>c.colSpan>1)||r.cells.length!==th.parentNode.cells.length))return;
 const i=th.cellIndex,was=th.getAttribute('aria-sort'),V=rows.map(r=>val(r.cells[i])),num=V.filter(v=>typeof v==='number').length>=V.filter(v=>typeof v==='string').length;
 const first=num&&!/^(rk|#|rank|l|losses|ga|pa|gb|era|whip|pos)$/i.test(th.textContent.trim())?-1:1,dir=was==='descending'?1:was==='ascending'?-1:first;
 [...th.parentNode.cells].forEach(c=>c.removeAttribute('aria-sort'));th.setAttribute('aria-sort',dir<0?'descending':'ascending');
 rows.map((r,k)=>[r,V[k],k]).sort((a,b)=>{const x=a[1],y=b[1];if(x==null||y==null)return x==null&&y==null?a[2]-b[2]:x==null?1:-1;if(typeof x!==typeof y)return typeof x==='number'?-1:1;return (x<y?-1:x>y?1:0)*dir||a[2]-b[2]}).forEach(x=>body.appendChild(x[0]))});
})();
