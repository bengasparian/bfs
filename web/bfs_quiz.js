/* BFS quizzes and Pick'em: Higher or Lower, Guess the Player, Trivia Blitz, the Daily Grid and today's picks, all made from BFS's own real,
   current numbers. A best score and the pick record stay on this device, and follow the account when there is one (template.html, ACC_KEYS). */
(()=>{
const B=BFS,E=esc,st=B.st,$=id=>document.getElementById(id);
const LS=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');localStorage.setItem(k,JSON.stringify(v));if(window.__accDirty)window.__accDirty(k)}catch(e){return null}};
// max: the highest score there is
const G={
 hl:{n:'Higher or Lower',c:"Two real numbers. Is the next one higher or lower?",max:150,d:'Pick a sport. Two real numbers at a time, from this season and from great single seasons back to 2004: higher or lower? See how long you can keep it going, up to 15 in a row.'},
 gp:{n:'Guess the Player',c:"Find the player in eight guesses.",w:'Daily puzzle',max:100,d:'Like Weddle: guess a player, and each guess shows how close you are (team, conference, division, position, age, number). Current players, all-time player-seasons, or the daily puzzle. Eight guesses.'},
 tr:{n:'Trivia Blitz',c:"Ten questions in 90 seconds.",max:100,d:'Pick a sport. 10 questions from thousands: champions and MVPs back to 1980, World Cups back to 1930, Heisman winners, stat leaders and awards back to 2004, where players went to college, were born and were drafted, and this season\'s numbers. 90 seconds, and no repeats until you\'ve seen them all.'},
 gr:{n:'Daily Grid',c:"Fill the 3×3 with players who fit both clues.",w:'New every day',max:200,d:'Pick a league: a new 3x3 grid every day of teams, awards, league leads, colleges and draft spots. Rarer right answers score more.'},
 pick:{n:"Pick'em",c:"Pick today's winners and keep your record.",d:"Pick today's winners. Your picks are checked when the games finish, and your record is kept."},
};
// each one's color and drawing
const PART={
 hl:['#22c55e','<path d="M7 20V5M3.4 8.6L7 5l3.6 3.6M17 4v15M13.4 15.4L17 19l3.6-3.6"/>'],gp:['#3b82f6','<circle cx="12" cy="8" r="3.8"/><path d="M4.6 20.5c.9-4.3 3.8-6.4 7.4-6.4s6.5 2.1 7.4 6.4"/><path d="M10.9 7a1.2 1.2 0 1 1 1.5 1.2c-.3.1-.4.3-.4.7M12 10.4v.1"/>'],
 tr:['#eab308','<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>'],gr:['#ec4899','<path d="M4 4h16v16H4zM9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16"/><path d="M5.6 6.6l.9.9 1.6-1.8M10.9 12l.9.9 1.6-1.8"/>'],pick:['#14b8a6','<path d="M7 4h10v4a5 5 0 0 1-10 0zM7 5.5H4c0 3 1.2 4.5 3.4 4.8M17 5.5h3c0 3-1.2 4.5-3.4 4.8M12 13v4M8.5 20.5c0-2.2 1.5-3.5 3.5-3.5s3.5 1.3 3.5 3.5z"/>']};
const bestOf=(g,v)=>g==='hl'?`${Math.round(v/10)} in a row`:String(v);
B.render.games=async()=>{const best=LS('bfs_best')||{};
 return `<div class="bday"><h2>Quizzes & Pick'em</h2><span class="bmut">Test what you know: new puzzles every day</span></div><div class="plgrid">${Object.entries(G).map(([id,g])=>{const s=id==='pick'?pickRec():best[id]?bestOf(id,best[id]):'';return `<button class="plcard pc-${id}" type="button" data-play="${id}"><span class="pcart no" style="--sp:${PART[id][0]}"><svg class="big" viewBox="0 0 24 24" aria-hidden="true">${PART[id][1]}</svg></span><b>${E(g.n)}</b><small>${E(g.c)}</small><span class="plft">${g.w?`<i>${E(g.w)}</i>`:''}${s?`<em>${id==='pick'?'Your record':'Your best'}: ${E(s)}</em>`:''}</span></button>`}).join('')}</div>`};
document.addEventListener('click',e=>{const b=e.target.closest('[data-play]');if(b)openGame(b.dataset.play)});

// ------------------------------------------------------------------ the quiz screen
let RUN=null,PLAY=0;
function openGame(g){const def=G[g];if(!def)return;closeGame();const my=++PLAY,o=document.createElement('div');o.id='pgame';o.className='pgame';
 o.innerHTML=`<div class="pgbar"><b>${E(def.n)}</b><span id="pghud"></span><button type="button" class="bfsx" aria-label="Close">×</button></div><div class="pgstage" id="pgstage"></div>`;
 document.body.appendChild(o);document.body.classList.add('noscroll');o.querySelector('.bfsx').onclick=closeGame;
 const done=(score,line)=>{const r0=RUN;RUN=null;if(r0&&r0.stop)setTimeout(()=>r0.stop(),0);if(my!==PLAY)return;
  const v=Math.max(0,Math.min(def.max,Math.round(score))),best=LS('bfs_best')||{},prev=best[g]||0,is=v>prev;if(is){best[g]=v;LS('bfs_best',best);confetti()}
  $('pgstage').innerHTML=`<div class="pgend">${g==='hl'?'':'<p class="pgt">Score</p>'}<div class="pgsc">${E(bestOf(g,v))}</div>${line?`<p>${line}</p>`:''}${is?'<p class="pgnew">New personal best!</p>':prev?`<p class="bmut">Your best: ${E(bestOf(g,prev))}</p>`:''}<div class="pgbtns"><button class="btn" type="button" id="pgagain">Play again</button></div></div>`;
  $('pgagain').onclick=()=>openGame(g)};
 RUN=GAMES[g]($('pgstage'),done,t=>{const h=$('pghud');if(h)h.innerHTML=t})}
function closeGame(){if(RUN&&RUN.stop)RUN.stop();RUN=null;PLAY++;const o=$('pgame');if(!o)return;o.remove();if(!$('bfsov')||$('bfsov').hidden)document.body.classList.remove('noscroll');if(st.view==='games')B.refresh()}
addEventListener('hashchange',closeGame);addEventListener('keydown',e=>{if(e.key==='Escape')closeGame()});      // going anywhere else (or Back) leaves the quiz
function confetti(){const c=document.createElement('div');c.className='celx ce-confetti';
 for(let i=0;i<46;i++){const s=document.createElement('i');s.style.left=(Math.random()*100)+'%';s.style.animationDelay=(Math.random()*.5)+'s';s.style.setProperty('--h',Math.floor(Math.random()*360));s.style.setProperty('--x',(Math.random()*2-1).toFixed(2));c.appendChild(s)}
 document.body.appendChild(c);setTimeout(()=>c.remove(),2600)}

// ---------------------------------------------------------------- the knowledge games (BFS's own data files)
// the sports a knowledge game can use: teams come from each sport's data, players from the fantasy data (NFL: the NFL tools)
const KSP=[['all','All sports'],['nfl','NFL'],['nba','NBA'],['nhl','NHL'],['mlb','MLB'],['soccer','Soccer'],['wnba','WNBA'],['college','College']];
const PLAYS=['nfl','nba','nhl','mlb'];
// before a knowledge game: which sport (remembered)
// the sport picker for the knowledge games: one sport, several (tap to add or remove) or all of them
function withSport(fn,needPlayers){return (el,done,hud)=>{let inner=null;const L=KSP.filter(([k])=>!needPlayers||k==='all'||PLAYS.includes(k));
 let sel=new Set(String(LS('bfs_ksp')||'all').split(',').filter(k=>L.some(([x])=>x===k)));if(!sel.size)sel.add('all');
 const paint=()=>{hud('Pick your sports');el.innerHTML=`<div class="pq"><h3 class="spt">Pick your sports</h3><p class="bmut">One, a few, or all of them: tap to add or remove.</p><div class="kspk">${L.map(([k,n])=>`<button type="button" class="${sel.has(k)?'btn':'ghost'}" aria-pressed="${sel.has(k)}" data-ks="${k}">${k==='all'||k==='college'?'':`<svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON[k]||''}</svg>`}${E(n)}</button>`).join('')}</div><div class="pgbtns"><button type="button" class="btn kspgo">Play${sel.has('all')?' · all sports':` · ${[...sel].map(k=>(KSP.find(x=>x[0]===k)||[,k])[1]).join(', ')}`}</button></div></div>`;
  el.querySelectorAll('[data-ks]').forEach(b=>b.onclick=()=>{const k=b.dataset.ks;if(k==='all'){sel=new Set(['all'])}else{sel.delete('all');sel.has(k)?sel.delete(k):sel.add(k);if(!sel.size)sel.add('all')}paint()});
  el.querySelector('.kspgo').onclick=()=>{const sp=[...sel].join(',');LS('bfs_ksp',sp);inner=fn(el,done,hud,sp)}};
 paint();return {stop(){if(inner&&inner.stop)inner.stop()}}}}
// one league at a time (the player games: Guess the Player and the Daily Grid)
function oneLeague(fn,title){return (el,done,hud)=>{let inner=null;const cur=LS('bfs_pg_sp')||'nfl';hud('Pick a league');
 el.innerHTML=`<div class="pq"><h3 class="spt">${E(title||'Pick a league')}</h3><div class="kspk">${PLAYS.map(k=>`<button type="button" class="${k===cur?'btn':'ghost'}" data-ks="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON[k]||''}</svg>${E(LGN[k])}</button>`).join('')}</div></div>`;
 el.querySelectorAll('[data-ks]').forEach(b=>b.onclick=()=>{LS('bfs_pg_sp',b.dataset.ks);inner=fn(el,done,hud,b.dataset.ks)});return {stop(){if(inner&&inner.stop)inner.stop()}}}}
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const rnd=a=>a[Math.floor(Math.random()*a.length)];
function card(el,html){el.innerHTML=`<div class="pq">${html}</div>`}


// ---- the knowledge-game question bank: real, current numbers from BFS (leaders, award races, team ratings, advanced stats) and
// the history in Moments, in many question types, with easy, medium and hard versions (closer choices, deeper players)
const LGN={nfl:'NFL',nba:'NBA',nhl:'NHL',mlb:'MLB',wnba:'WNBA',ncaaf:'college football',ncaam:'college basketball',epl:'Premier League',laliga:'La Liga',bund:'Bundesliga',seriea:'Serie A',ligue1:'Ligue 1',mls:'MLS'};
const lsOf1=sp=>sp==='all'?['nfl','nba','nhl','mlb','wnba','ncaaf','ncaam','epl','laliga','bund','seriea','ligue1','mls']:sp==='soccer'?['epl','laliga','bund','seriea','ligue1','mls']:sp==='college'?['ncaaf','ncaam']:[sp];
const lsOf=sp=>[...new Set(String(sp).split(',').flatMap(lsOf1))];   // several sports: 'nfl,nba'
const inLg=s=>['nfl','nba','nhl','wnba','epl','bund'].includes(s)?'the '+LGN[s]:s==='mlb'?'the majors':LGN[s];     // in the NBA, in college football
const catName=c=>String(c.n||'').replace(/^Average /,'').replace(/^3 points field goal percentage$/,'3-point percentage').replace(/Free Throws Percentage/,'free-throw percentage').toLowerCase();
const low=c=>/goals against|earned run|walks plus hits|personal fouls/i.test(c.n||'');     // categories where lower leads
const R_=w=>(w.rows||[]).slice(0,7).map(x=>x.n);
const pick3=(L,a,n=3)=>shuffle(L.filter(x=>x!==a)).slice(0,n);
const uniq=a=>[...new Set(a)];
// great moments in sports, for the history questions: how hard the year is to place, what, which sport, the day, the story
const MOMENTS=[
 [2,'Jackie Robinson debuts','⚾','April 15, 1947','Jackie Robinson plays first base for the Brooklyn Dodgers and breaks Major League Baseball\'s color line.'],
 [2,'Wilt scores 100','🏀','March 2, 1962','Wilt Chamberlain scores 100 points for the Philadelphia Warriors against the Knicks in Hershey, Pennsylvania, still the NBA record.'],
 [2,'Namath\'s guarantee','🏈','January 12, 1969','Joe Namath guarantees a win, and the AFL\'s Jets beat the NFL\'s Colts 16-7 in Super Bowl III.'],
 [2,'Bobby Orr flies','🏒','May 10, 1970','Bobby Orr scores in overtime against St. Louis and flies through the air as the Bruins win the Stanley Cup.'],
 [2,'The Immaculate Reception','🏈','December 23, 1972','Franco Harris scoops a deflected pass off his shoelaces and scores: Steelers 13, Raiders 7 in the playoffs.'],
 [2,'Hank Aaron\'s 715th','⚾','April 8, 1974','Hank Aaron homers off Al Downing for No. 715 and passes Babe Ruth as baseball\'s home run king.'],
 [2,'The Rumble in the Jungle','🥊','October 30, 1974','Muhammad Ali leans on the ropes, lets George Foreman punch himself out, and knocks him out in the eighth round in Kinshasa.'],
 [3,'The Miracle on Ice','🏒','February 22, 1980','A team of American college players beats the Soviet Union 4-3 at the Lake Placid Olympics.'],
 [2,'The Catch','🏈','January 10, 1982','Joe Montana throws, Dwight Clark leaps in the back of the end zone, and the 49ers beat Dallas 28-27 to reach the Super Bowl.'],
 [2,'Gretzky\'s 92','🏒','1981-82 season','Wayne Gretzky scores 92 goals in one season, an NHL record nobody has come close to since.'],
 [2,'Flutie\'s Hail Mary','🏈','November 23, 1984','Doug Flutie\'s last-second heave finds Gerard Phelan: Boston College 47, Miami 45.'],
 [3,'The Hand of God and the Goal of the Century','⚽','June 22, 1986','Diego Maradona scores twice in four minutes against England at the World Cup: one with his hand, one past five defenders.'],
 [2,'Gibson\'s home run','⚾','October 15, 1988','A hobbling Kirk Gibson pinch-hits and homers off Dennis Eckersley to win Game 1 of the World Series for the Dodgers.'],
 [3,'The Shot','🏀','May 7, 1989','Michael Jordan hangs in the air over Craig Ehlo and hits at the buzzer: Bulls 101, Cavaliers 100.'],
 [2,'Douglas shocks Tyson','🥊','February 11, 1990','Buster Douglas, a 42-to-1 underdog, knocks out the unbeaten Mike Tyson in the tenth round in Tokyo.'],
 [2,'Laettner\'s shot','🏀','March 28, 1992','Grant Hill throws the length of the floor, Christian Laettner turns and scores: Duke 104, Kentucky 103 in overtime.'],
 [2,'The first WNBA dunk','🏀','July 30, 2002','Lisa Leslie of the Los Angeles Sparks dunks on a breakaway against the Miami Sol, the first dunk in WNBA history.'],
 [3,'The Reverse of the Curse','⚾','October 2004','Down 3-0 to the Yankees, the Red Sox win four straight, the first team in baseball history to come back from 0-3, and go on to win the World Series.'],
 [2,'Kobe\'s 81','🏀','January 22, 2006','Kobe Bryant scores 81 points against the Toronto Raptors, the second-most in NBA history.'],
 [3,'The Helmet Catch','🏈','February 3, 2008','David Tyree pins Eli Manning\'s pass to his helmet, and the Giants end the Patriots\' perfect season in Super Bowl XLII.'],
 [3,'Agüerooooo','⚽','May 13, 2012','At 93:20 Sergio Agüero scores to beat QPR 3-2 and win Manchester City the Premier League on goal difference.'],
 [3,'Ray Allen\'s corner three','🏀','June 18, 2013','Down three with seconds left in Game 6 of the Finals, Ray Allen backpedals to the corner and ties it; the Heat go on to win the title.'],
 [3,'The Kick Six','🏈','November 30, 2013','Alabama tries a 57-yard field goal on the last play; Chris Davis catches it short and runs it back 109 yards: Auburn 34, Alabama 28.'],
 [3,'Butler\'s goal-line pick','🏈','February 1, 2015','Malcolm Butler jumps the route at the 1-yard line and seals the Patriots\' win in Super Bowl XLIX.'],
 [3,'Holm\'s head kick','🥊','November 2015','Holly Holm knocks out the unbeaten Ronda Rousey with a head kick in the second round at UFC 193 in Melbourne.'],
 [3,'The Block','🏀','June 19, 2016','LeBron James chases down Andre Iguodala in Game 7 of the Finals; the Cavaliers finish the comeback from 3-1 down.'],
 [3,'28-3','🏈','February 5, 2017','Down 28-3 in Super Bowl LI, the Patriots score 31 straight points and beat Atlanta 34-28 in the first Super Bowl overtime.'],
 [3,'Messi\'s World Cup','⚽','December 18, 2022','Argentina and France draw 3-3 in maybe the greatest final ever; Argentina win on penalties and Lionel Messi finally lifts the World Cup.']];
async function qbank(sp){const LS_=lsOf(sp);const [L,Ds,ADV]=await Promise.all([B.data('leaders'),Promise.all(LS_.map(s=>B.data(s).catch(()=>null))),Promise.all(['nba','nfl','nhl'].filter(s=>LS_.includes(s)).map(s=>B.data('adv_'+s).then(a=>[s,a]).catch(()=>[s,null])))]);
 const Q=[];let TY='';const add=(d,q,a,o,ex,s)=>{o=uniq(o);if(o.length<2||!o.includes(a))return;Q.push({d,q,a,o:shuffle(o),ex,s,ty:TY})};
 LS_.forEach((s,i)=>{const X=L&&L.sports&&L.sports[s],D=Ds[i],lg=LGN[s];
  // leaders: who leads, who ranks Nth, how much, who has more, which team
  (X&&X.cats||[]).filter(c=>(c.rows||[]).length>=6&&!/kickoff|punt|personal fouls|efficiency|quarterback rating|^points$|double double|total points|interception yards/i.test(c.n||'')).forEach(c=>{const R=c.rows,only=k=>R[k]&&R.filter(x=>x.dv===R[k].dv).length===1,cn=catName(c),nm=R.map(r=>r.n),rate=/percent|average|per game|rating|per inning|era$/i.test(c.n||'');
   TY='lead';if(only(0))add(1,`Who leads ${inLg(s)} in ${cn}?`,R[0].n,[R[0].n,...pick3(nm.slice(1,6))],`${R[0].n} (${R[0].tm||''}): ${R[0].dv}`,s);
   const k=2+Math.floor(Math.random()*3);TY='rank';if(only(k))add(3,`Who ranks ${qord(k+1)} in ${inLg(s)} in ${cn}?`,R[k].n,[R[k].n,...pick3(nm.slice(0,Math.min(9,R.length)),R[k].n)],`${R[k].n}: ${R[k].dv} (${qord(k+1)})`,s);
   const j=Math.floor(Math.random()*Math.min(8,R.length)),r=R[j],vals=uniq(R.map(x=>x.dv)).filter(v=>v!==r.dv);
   TY='value';if(vals.length>=3)add(2,`${r.n}${r.tm?` (${r.tm})`:''}: which is the right number in ${cn}?`,r.dv,[r.dv,...shuffle(vals.slice(Math.max(0,j-3),j+4)).slice(0,3)],`${r.n}: ${r.dv}${only(j)?', '+qord(j+1)+' in '+inLg(s):''}`,s);
   const a=Math.floor(Math.random()*(R.length-1)),b=Math.min(R.length-1,a+1+Math.floor(Math.random()*2));if(R[a].dv!==R[b].dv){const hi=low(c)?(R[a].v<R[b].v?R[a]:R[b]):(R[a].v>R[b].v?R[a]:R[b]);
    TY='pair';add(b-a<=1?3:2,rate?`${low(c)?'Lower':'Higher'} ${cn}: ${R[a].n} or ${R[b].n}?`:`More ${cn}: ${R[a].n} or ${R[b].n}?`,hi.n,[R[a].n,R[b].n],`${R[a].n} ${R[a].dv} · ${R[b].n} ${R[b].dv}`,s)}
   const t=R[Math.min(R.length-1,3+Math.floor(Math.random()*Math.max(1,R.length-3)))];if(t&&t.tm&&D&&D.teams){const tn=ab=>{const m=Object.values(D.teams).find(x=>x.ab===ab);return m?m.n:''};
    const others=shuffle(Object.values(D.teams).map(x=>x.n).filter(n=>n!==tn(t.tm))).slice(0,3);TY='team';if(tn(t.tm))add(2,`Which team does ${t.n} play for?`,tn(t.tm),[tn(t.tm),...others],`${t.n} plays for the ${tn(t.tm)}`,s)}});
  // award races and winners
  TY='award';(X&&X.awards||[]).filter(w=>w.k!=='best').forEach(w=>{const nm=String(w.n||'').replace(/ (ladder|race)$/,'');
   if((w.rows||[]).length>=5&&!w.final&&!w.won){const R=w.rows;add(2,`Who is No. 1 in BFS's ${lg} ${nm} race right now?`,R[0].n,[R[0].n,...pick3(R.slice(1,6).map(x=>x.n))],`${R[0].n} leads: ${R[0].line||''}`,s);
    if(R[2])add(3,`Who is No. 3 in BFS's ${lg} ${nm} race?`,R[2].n,[R[2].n,...pick3(R.slice(0,7).map(x=>x.n),R[2].n)],`No. 3: ${R[2].n}`,s)}
   if(w.won&&w.won.w&&R_(w).length>=3)add(2,`Who won the ${w.season||''} ${s==='wnba'?'WNBA ':''}${w.won.n||nm}?`.replace('  ',' '),w.won.w,[w.won.w,...pick3(R_(w).filter(n=>n!==w.won.w))],`${w.won.w}${w.won.tm?' ('+w.won.tm+')':''}`,s);
    (w.winners||[]).forEach(x=>{const co=/coach|manager/i.test(x.n||''),pool_=(w.winners||[]).filter(y=>/coach|manager/i.test(y.n||'')===co).map(y=>y.w).concat(x.also||[]).map(z=>String(z).replace(/ \(.*$/,''));if(uniq(pool_).length>=3)add(2,`Who won the ${w.season||''} ${x.n}?`.replace('  ',' '),x.w,[x.w,...pick3(uniq(pool_),x.w)],`${x.w}${x.tm?' ('+x.tm+')':''}`,s)})});
  // teams: ratings, records, luck, schedule
  TY='teams';if(D&&D.order&&D.order.length>=8){const T=D.order.map(t=>Object.assign({id:t},D.teams[t])),nm=T.map(t=>t.n);
   add(1,`Who is No. 1 in BFS ${lg} Power right now?`,T[0].n,[T[0].n,...pick3(nm.slice(1,8))],`${T[0].n}: ${sgn(T[0].P)} BFS Power`,s);
   const by=(k,dir)=>T.filter(t=>t[k]!=null).sort((a,b)=>dir*(b[k]-a[k]));
   const off=by('off',1),def=by('def',1),lk=by('luck',1),so=by('sos',1);
   if(off.length>5)add(2,`Which ${lg} team has the best offense by BFS's ratings (scoring vs average, schedule removed)?`,off[0].n,[off[0].n,...pick3(off.slice(1,7).map(t=>t.n))],`${off[0].n}: ${sgn(off[0].off)} a game`,s);
   if(def.length>5)add(2,`Which ${lg} team has the best defense by BFS's ratings?`,def[0].n,[def[0].n,...pick3(def.slice(1,7).map(t=>t.n))],`${def[0].n}: ${sgn(def[0].def)} a game`,s);
   if(lk.length>5)add(3,`Which ${lg} team has won the most games beyond what its scoring margin predicts (the "luckiest")?`,lk[0].n,[lk[0].n,...pick3(lk.slice(1,8).map(t=>t.n))],`${lk[0].n}: ${sgn(lk[0].luck)} wins vs expected`,s);
   if(so.length>5)add(3,`Which ${lg} team has faced the toughest schedule so far by BFS Power?`,so[0].n,[so[0].n,...pick3(so.slice(1,8).map(t=>t.n))],`${so[0].n}: opponents average ${sgn(so[0].sos)}`,s);
   const r=T[Math.floor(Math.random()*Math.min(T.length,20))];if(r.rec){const recs=uniq(T.map(t=>t.rec).filter(x=>x&&x!==r.rec));if(recs.length>=3)add(2,`${r.n}: what is their record?`,r.rec,[r.rec,...shuffle(recs.filter(x=>Math.abs(+String(x).split('-')[0]-+String(r.rec).split('-')[0])<=3)).slice(0,3)],`${r.n}: ${r.rec}`,s)}
   const a=T[Math.floor(Math.random()*Math.min(T.length,16))],b=T[Math.floor(Math.random()*Math.min(T.length,16))];if(a!==b&&a.P!=null&&b.P!=null)add(Math.abs(a.P-b.P)<2?3:2,`Who is better by BFS Power: ${a.n} or ${b.n}?`,a.P>b.P?a.n:b.n,[a.n,b.n],`${a.n} ${sgn(a.P)} · ${b.n} ${sgn(b.P)}`,s)}});
 // advanced stats
 TY='adv';ADV.forEach(([s,A])=>{if(!A||!A.players)return;const P_=Object.values(A.players).filter(p=>p.q);
  const top=(k,f)=>P_.filter(p=>p.s&&p.s[k]&&(!f||f(p))).sort((a,b)=>b.s[k][0]-a.s[k][0]);
  const ask=(k,label,f,fmtv)=>{const L_=top(k,f);if(L_.length<8)return;add(3,`Who leads ${inLg(s)} in ${label} this season (among regulars)?`,L_[0].n,[L_[0].n,...pick3(L_.slice(1,7).map(p=>p.n))],`${L_[0].n}: ${fmtv(L_[0].s[k][0])}`,s)};
  if(s==='nba'){ask('vorp','VORP (value over a replacement player)',null,v=>v.toFixed(1));ask('bpm','Box Plus/Minus',null,v=>(v>0?'+':'')+v.toFixed(1));ask('ts','true shooting %',null,v=>(100*v).toFixed(1)+'%')}
  if(s==='nfl'){ask('epa_db','EPA per dropback (QBs)',p=>p.pos==='QB',v=>v.toFixed(2));ask('wopr','WOPR (receiver opportunity)',p=>p.pos==='WR'||p.pos==='TE',v=>v.toFixed(2));ask('havoc','BFS havoc plays',p=>['DL','LB','DB'].includes(p.pos),v=>String(v))}
  if(s==='nhl'){ask('p60','points per 60 minutes',p=>p.pos==='F',v=>v.toFixed(2));ask('gsaa','goals saved above average (goalies)',p=>p.pos==='G',v=>v.toFixed(1))}});
 // history: the great moments, by year
 const SPL=String(sp).split(',');if(SPL.includes('all')||SPL.some(x=>['nfl','nba','nhl','mlb','soccer','wnba','college','mma','boxing'].includes(x))){const SPOF={'🏈':['nfl','college'],'🏀':['nba','wnba','college'],'🏒':['nhl'],'⚾':['mlb'],'⚽':['soccer'],'🥊':['mma','boxing']};
  TY='hist';MOMENTS.forEach(m=>{const y=+(String(m[3]).match(/(\d{4})$/)||[])[1];if(!y||(!SPL.includes('all')&&!(SPOF[m[2]]||[]).some(x=>SPL.includes(x))))return;
   const o=uniq([y,...shuffle([y-8,y-5,y-3,y-2,y-1,y+1,y+2,y+3,y+5,y+8]).slice(0,3)]).map(String);add(m[0],`${m[1]}: what year? ${m[4]}`,String(y),o,`${m[1]}: ${m[3]}`,'hist')})}
 return Q}
// ten questions: 3 warm-ups, 4 pros, 3 experts, never more than two of one kind and never the same question twice
// Trivia Blitz mixes this season's numbers with the history bank (data/trivia.json: champions since 1980, World Cups since 1930,
// season leaders and awards since 2004). Questions you've seen are remembered on this device and skipped until you've seen them all.
const SEENK='bfs_trseen';
const qhash=s=>{let h=0;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return (h>>>0).toString(36)};
function histMix(Q,H,sp){let seen;try{seen=new Set(JSON.parse(localStorage.getItem(SEENK)||'[]'))}catch(e){seen=new Set()}
 const want=String(sp).split(',').includes('all')?null:new Set(String(sp).split(','));const hist=(H&&H.q||[]).filter(q=>!want||want.has(q.sp)).map(q=>({id:'h'+q.id,q:q.q,o:q.o,a:q.o[q.a],ex:q.x,d:q.d,ty:'h'+q.t}));
 const cur=Q.map(q=>Object.assign({id:'c'+qhash(q.q)},q));
 const pool=hist.concat(cur);let fresh=pool.filter(q=>!seen.has(q.id));
 if(fresh.length<10){pool.forEach(q=>seen.delete(q.id));fresh=pool}               // seen them all: start the cycle again
 // six from history and four from this season (or all ten from whichever has questions), warm-ups first
 const H6=quizSet(fresh.filter(q=>q.id[0]==='h'),hist.length?(cur.length?6:10):0);
 let qs=H6.concat(quizSet(fresh.filter(q=>q.id[0]==='c'),10-H6.length));
 if(qs.length<10)qs=qs.concat(quizSet(fresh.filter(q=>!qs.includes(q)),10-qs.length));
 qs=qs.slice(0,10).sort((a,b)=>a.d-b.d);qs.forEach(q=>seen.add(q.id));
 try{localStorage.setItem(SEENK,JSON.stringify([...seen].slice(-8000)))}catch(e){}
 return qs}
function quizSet(Q,n=10){const out=[],used=new Set(),per={};const ok=q=>!used.has(q.q)&&(per[q.ty]||0)<2;
 const take=(L,k)=>{for(const q of shuffle(L.slice())){if(k<=0||out.length>=n)break;if(!ok(q))continue;used.add(q.q);per[q.ty]=(per[q.ty]||0)+1;out.push(q);k--}};
 take(Q.filter(q=>q.d===1),3);take(Q.filter(q=>q.d===2),4);take(Q.filter(q=>q.d===3),3);if(out.length<n){Object.keys(per).forEach(k=>per[k]=0);take(Q,n-out.length)}
 return out.sort((a,b)=>a.d-b.d)}
const sgn=v=>(v>0?'+':'')+(+v).toFixed(1);
const qord=n=>n+(n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'})[n%10]||'th');
const DL=['','Warm-up','Pro','Expert'];
// ---- Trivia Blitz: 10 questions, warm-ups first, experts last, 90 seconds
function TR(el,done,hud,sp){let alive=true,score=0,i=0,end=0,timer=0,streak=0;
 (async()=>{const [Q,H]=await Promise.all([qbank(sp),B.data('trivia').catch(()=>null)]);const qs=histMix(Q,H,sp);if(!alive)return;if(qs.length<5){card(el,'<p>Not enough questions for this sport right now. Try All sports.</p>');return}
  end=performance.now()+90000;
  const clock=()=>{if(!alive)return;const left=Math.max(0,Math.ceil((end-performance.now())/1000));hud(`${left}s · ${i}/${qs.length} · score ${score}`);const b=el.querySelector('.trbar i');if(b)b.style.width=(100*left/90)+'%';if(left<=0){alive=false;done(score,`${score/10} right before the clock ran out.`);return}timer=setTimeout(clock,250)};clock();
  const ask=()=>{if(!alive)return;if(i>=qs.length){alive=false;clearTimeout(timer);done(score,`${score/10} of ${qs.length} right.`);return}const q=qs[i];
   card(el,`<div class="trbar"><i></i></div><div class="trhd"><span class="trd d${q.d}">${DL[q.d]}</span><span class="bmut">Question ${i+1} of ${qs.length}${streak>1?` · ${streak} in a row 🔥`:''}</span></div><div class="trq">${E(q.q)}</div><div class="tro">${q.o.map(o=>`<button class="ghost" type="button" data-o="${E(o)}">${E(o)}</button>`).join('')}</div><div class="trex" aria-live="polite"></div>`);
   el.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>{const ok=b.dataset.o===q.a;b.classList.add(ok?'good':'bad');if(ok){score+=10;streak++}else{streak=0;const r=[...el.querySelectorAll('[data-o]')].find(x=>x.dataset.o===q.a);if(r)r.classList.add('good')}
    el.querySelectorAll('[data-o]').forEach(x=>x.disabled=true);const ex=el.querySelector('.trex');if(ex&&q.ex)ex.innerHTML=`<b>${ok?'Right.':'Not quite.'}</b> ${E(q.ex)}`;i++;setTimeout(ask,ok?1100:1900)})};
  ask()})();return {stop(){alive=false;clearTimeout(timer)}}}

// ---- Higher or Lower: real stat lines from the league leaders; the pairs get closer as your streak grows
function HL(el,done,hud,sp){let streak=0,alive=true;
 (async()=>{const LS_=lsOf(sp);const [L,Ds]=await Promise.all([B.data('leaders'),Promise.all(LS_.map(s=>B.data(s).catch(()=>null)))]);
  const sets=[];LS_.forEach((s,i)=>{const X=L&&L.sports&&L.sports[s];(X&&X.cats||[]).filter(c=>(c.rows||[]).length>=10&&!/kickoff/i.test(c.n||'')).forEach(c=>sets.push({lab:`${LGN[s]} · ${c.n} this season`,items:c.rows.map((r,k)=>({n:r.n,sub:`${r.tm||''} · ${qord(k+1)} in the ${LGN[s]}`,v:r.v,dv:r.dv,img:r.id&&['nba','nhl','mlb','nfl','wnba'].includes(s)?`https://a.espncdn.com/i/headshots/${s}/players/full/${r.id}.png`:null}))}));
   const D=Ds[i];if(D&&D.order&&D.order.length>=10){const T=D.order.map(t=>D.teams[t]);sets.push({lab:`${LGN[s]} · BFS Power`,items:T.map((t,k)=>({n:t.n,sub:`${t.rec||''} · No. ${k+1}`,v:t.P,dv:sgn(t.P),img:t.logo}))});
    const off=T.filter(t=>t.off!=null).sort((a,b)=>b.off-a.off);if(off.length>=10)sets.push({lab:`${LGN[s]} · BFS offense rating`,items:off.map((t,k)=>({n:t.n,sub:`No. ${k+1} offense`,v:t.off,dv:sgn(t.off),img:t.logo}))})}});
  // all time: single seasons since 2004 (top-five finishes on ESPN's leaderboards), half of the rounds
  const PP=await B.data('people').catch(()=>null);const AT=(PP&&PP.hl||[]).filter(x=>LS_.includes(x.sp));
  if(!sets.length&&!AT.length){card(el,'<p>Not enough live numbers for this sport right now.</p>');return}
  const draw=()=>{if(!alive)return;const S=AT.length&&(!sets.length||Math.random()<.55)?rnd(AT):rnd(sets),N=S.items.length,gap=streak<3?5+Math.floor(Math.random()*6):streak<7?2+Math.floor(Math.random()*3):1;
   let i=Math.floor(Math.random()*Math.max(1,N-gap)),a=S.items[i],b=S.items[Math.min(N-1,i+gap)];if(Math.random()<.5)[a,b]=[b,a];if(a.v===b.v){setTimeout(draw,0);return}
   const img=o=>o.img?`<img src="${E(o.img)}" alt="" loading="lazy" onerror="this.remove()">`:'';
   hud(`${streak} in a row`);
   card(el,`<div class="hlstat">${E(S.lab)}</div><div class="hltier">${streak<3?'Warm-up: far apart':streak<7?'Pro: getting close':'Expert: neighbors in the rankings'}</div><div class="hlrow"><div class="hlc">${img(a)}<b>${E(a.n)}</b><small>${E(a.sub)}</small><span class="hlv">${E(String(a.dv))}</span></div><div class="hlvs">vs</div><div class="hlc">${img(b)}<b>${E(b.n)}</b><small>${E(/ · /.test(b.sub)?b.sub.replace(/ · .*$/,''):b.sub)}</small><span class="hlv">?</span></div></div>
   <div class="pgbtns"><button class="btn" data-hl="1" type="button">Higher</button><button class="btn" data-hl="-1" type="button">Lower</button></div>`);
   el.querySelectorAll('[data-hl]').forEach(x=>x.onclick=()=>{const up=+x.dataset.hl>0,ok=up?b.v>a.v:b.v<a.v;const hv=el.querySelectorAll('.hlv')[1];{const dec=(String(b.dv).split('.')[1]||'').replace(/[^0-9]/g,'').length,suf=String(b.dv).replace(/^[−+\-]?[\d,.]+/,''),t0=performance.now();const run=()=>{const k=Math.min(1,(performance.now()-t0)/650),v=b.v*(1-Math.pow(1-k,3));hv.textContent=k<1?v.toFixed(dec)+suf:String(b.dv);if(k<1)requestAnimationFrame(run)};run()}el.querySelectorAll('.hlc small')[1].textContent=b.sub;el.querySelectorAll('[data-hl]').forEach(y=>y.disabled=true);
    el.querySelector('.hlrow').classList.add(ok?'good':'bad');if(ok){streak++;if(streak>=15){setTimeout(()=>done(150,'A perfect 15 in a row.'),800);return}setTimeout(draw,1000)}else setTimeout(()=>done(streak*10,`${streak} in a row.`),1300)})};
  draw()})();return {stop(){alive=false}}}

// ---- Guess the Player, Weddle-style: guess a player, and every guess shows how close you are (team, conference, division,
// position, age, number, season), green for a match, yellow for close, arrows for higher or lower. Three modes:
// Current players (this season's rosters), All-time (any player-season since 2004: the season counts, green if exact, yellow
// within 2), and Daily (one season, the same puzzle for everyone today). Answers are players people know (fantasy-relevant
// today; a top-five finish or an award for the all-time seasons). Eight guesses.
const PGD={};const pgData=async sp=>PGD[sp]||(PGD[sp]=await fetch(`data/pg_${sp}.json?v=${Math.floor(Date.now()/36e5)}`).then(r=>r.ok?r.json():null).catch(()=>null));
const daySeed=(s)=>{let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)>>>0}return ()=>((h=Math.imul(h^(h>>>15),2246822507)>>>0)/4294967296)};
function GPW(el,done,hud,sp){let alive=true;
 (async()=>{const D=await pgData(sp);if(!alive)return;if(!D||!D.cur||!D.cur.length){card(el,'<p>The player list for this league is still loading. Try again in a few minutes.</p>');return}
  const T=D.teams,PG=D.posg||{},lg=LGN[sp],day=B.etDay();
  const years=Object.keys(D.lab).map(Number).sort((a,b)=>a-b),yLab=y=>D.lab[y]||String(y);
  const pick=mode=>{
   if(mode==='cur'){const A=D.cur.filter(r=>r[5]);const r=rnd(A);return {mode,ans:{n:r[0],tm:r[1],pos:r[2],age:r[3],jer:r[4],id:r[6]}}}
   if(mode==='all'){const A=D.all.filter(r=>r[6]&&r[3]);const r=rnd(A);return {mode,ans:row(r)}}
   const R=daySeed(day+'|'+sp);const yr=years.filter(y=>D.all.some(r=>r[1]===y&&r[6]&&r[3]));const Y=yr[Math.floor(R()*yr.length)];const A=D.all.filter(r=>r[1]===Y&&r[6]&&r[3]);
   return {mode,Y,ans:row(A[Math.floor(R()*A.length)])}};
  const row=r=>({n:r[0],y:r[1],tn:D.tn[r[2]],tm:r[3],pos:r[4],age:r[5],two:r[7]});
  let G=null,guesses=[],over=false,mode=LS('bfs_gpw_mode')||'cur';
  const opts=()=>G.mode==='cur'?D.cur.map(r=>({k:r[0]+'|'+r[1],lab:r[0],sub:`${T[r[1]]?T[r[1]][1]||r[1]:r[1]} · ${r[2]}`,v:{n:r[0],tm:r[1],pos:r[2],age:r[3],jer:r[4],id:r[6]}}))
   :(G.mode==='all'?D.all:D.all.filter(r=>r[1]===G.Y)).filter(r=>r[3]).map(r=>({k:r[0]+'|'+r[1],lab:r[0],sub:`${yLab(r[1])} · ${D.tn[r[2]]}`,v:row(r)}));
  let OPT=[];
  const cell=(cls,txt,tip)=>`<span class="wd ${cls}"${tip?` title="${E(tip)}"`:''}>${txt}</span>`;
  const num=(g,a,near)=>g==null||a==null?cell('','–'):g===a?cell('g',g):cell(Math.abs(g-a)<=near?'y':'',`${g} ${a>g?'↑':'↓'}`);
  const cmp=g=>{const a=G.ans,tg=T[g.tm]||[],ta=T[a.tm]||[];const c=[];
   c.push(g.tm===a.tm?cell('g',E(g.tm||'–'),tg[0]):cell(tg[3]&&tg[3]===ta[3]?'y':'',E(g.tm||'–'),(tg[0]||'')+(tg[3]&&tg[3]===ta[3]?' (same division)':'')));
   c.push(cell(tg[2]&&tg[2]===ta[2]?'g':'',E(tg[2]||'–')));c.push(cell(tg[3]&&tg[3]===ta[3]?'g':'',E((tg[3]||'–').replace(/^(AFC|NFC|AL|NL) /,''))));
   c.push(g.pos===a.pos?cell('g',E(g.pos)):cell(PG[g.pos]&&PG[g.pos]===PG[a.pos]?'y':'',E(g.pos||'–'),PG[g.pos]&&PG[g.pos]===PG[a.pos]?'Same position group':''));
   if(G.mode==='all')c.push(g.y===a.y?cell('g',E(yLab(g.y))):cell(Math.abs(g.y-a.y)<=2?'y':'',`${E(yLab(g.y))} ${a.y>g.y?'↑':'↓'}`));
   c.push(num(g.age,a.age,2));if(G.mode==='cur')c.push(num(g.jer!=null?+g.jer:null,a.jer!=null?+a.jer:null,2));return c.join('')};
  const head=()=>`<div class="wdh"><span>Team</span><span>${sp==='mlb'?'League':'Conf'}</span><span>Div</span><span>Pos</span>${G.mode==='all'?'<span>Season</span>':''}<span>Age</span>${G.mode==='cur'?'<span>#</span>':''}</div>`;
  const reveal=()=>{const a=G.ans;return `<div class="wdans">${G.mode==='cur'&&a.id?`<img src="https://a.espncdn.com/i/headshots/${sp}/players/full/${E(a.id)}.png" alt="" onerror="this.remove()">`:''}<div><b>${E(a.n)}</b><small>${E(G.mode==='cur'?(T[a.tm]||[a.tm])[0]:`${yLab(a.y)} ${a.tn}`)} · ${E(a.pos||'')}${a.age?` · age ${a.age}`:''}${a.jer?` · #${E(a.jer)}`:''}</small></div></div>`};
  const paint=msg=>{if(!alive)return;const left=8-guesses.length;hud(`${lg} · ${G.mode==='cur'?'Current players':G.mode==='all'?'All-time':`Daily · ${yLab(G.Y)}`} · ${left} guess${left===1?'':'es'} left`);
   el.innerHTML=`<div class="pq wdl"><div class="wdmodes">${[['cur','Current players'],['all','All-time'],['day','Daily']].map(([k,n])=>`<button type="button" class="${G.mode===k?'btn':'ghost'}" data-wm="${k}">${n}</button>`).join('')}</div>
    <p class="bmut">${G.mode==='cur'?`Any player on a ${lg} roster right now.`:G.mode==='all'?`A ${lg} player-season (the answer is a season since 2004 with a top-five finish or an award): guess the player and the season. Season is green if exact, yellow within 2.`:`Today's puzzle, the same for everyone: a player from the ${yLab(G.Y)} ${lg} season.`} Green: match. Yellow: close (same division, same position group, within 2). Arrows: the answer is higher or lower.</p>
    ${over?reveal():`<div class="gpin"><input id="wdq" placeholder="Guess a player (${8-guesses.length} left)" autocomplete="off"><div id="wdac" class="gpac"></div></div>`}
    ${msg?`<p class="bmut">${msg}</p>`:''}
    <div class="wdwrap">${guesses.length?head():''}${guesses.slice().reverse().map(g=>`<div class="wdg"><div class="wdn">${E(g.n)}${G.mode!=='cur'?` <small>${E(yLab(g.y))} · ${E(g.tn||'')}</small>`:''}</div><div class="wdr">${cmp(g)}</div></div>`).join('')}</div>
    <div class="pgbtns">${over?'':'<button class="ghost" id="wdgive" type="button">Give up</button>'}</div></div>`;
   el.querySelectorAll('[data-wm]').forEach(b=>b.onclick=()=>{if(b.dataset.wm===G.mode)return;LS('bfs_gpw_mode',b.dataset.wm);start(b.dataset.wm)});
   const g=$('wdgive');if(g)g.onclick=()=>end(0,`It was ${G.ans.n}.`);
   const q=$('wdq');if(!q)return;q.focus();
   q.oninput=()=>{const v=q.value.toLowerCase().trim();const ac=$('wdac');const used=new Set(guesses.map(x=>x.n+'|'+(x.y||x.tm)));
    ac.innerHTML=v.length<2?'':OPT.filter(o=>o.lab.toLowerCase().includes(v)&&!used.has(o.v.n+'|'+(o.v.y||o.v.tm))).slice(0,8).map((o,i)=>`<button type="button" data-o="${i}" data-k="${E(o.k)}">${E(o.lab)} <small>${E(o.sub)}</small></button>`).join('');
    ac.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{const o=OPT.find(x=>x.k===b.dataset.k);if(!o)return;guesses.push(o.v);
     const a=G.ans,ok=o.v.n===a.n&&(G.mode==='cur'||o.v.y===a.y);
     if(ok){end(Math.max(16,100-12*(guesses.length-1)),`${a.n} in ${guesses.length} guess${guesses.length>1?'es':''}.`);return}
     if(o.v.n===a.n&&G.mode==='all'){paint(`Right player, wrong season.`)}
     else if(guesses.length>=8)end(0,`Out of guesses. It was ${a.n}.`);else paint()})}};
  const board=()=>`<div class="pq wdl"><div class="wdhd">Your run: ${guesses.length} guess${guesses.length===1?'':'es'}</div>${reveal()}<div class="wdwrap">${head()}${guesses.map((g,i)=>`<div class="wdg"><div class="wdn"><span class="wdi">${i+1}</span> ${E(g.n)}${G.mode!=='cur'?` <small>${E(yLab(g.y))} · ${E(g.tn||'')}</small>`:''}</div><div class="wdr">${cmp(g)}</div></div>`).join('')}</div></div>`;
  const end=(pts,line)=>{over=true;paint(line);setTimeout(()=>{if(alive)done(pts,line,board())},900)};
  const start=m=>{G=pick(m);guesses=[];over=false;OPT=opts();paint()};start(mode)})();
 return {stop(){alive=false}}}

// ---- Daily Grid: a 3x3 board per league, different every day. Each square is a row category and a column category (teams,
// awards, league leads, colleges, the draft...); name a player who fits both. Nine guesses, each player once. Rarer correct
// answers score more: the rarity is BFS's estimate of how many people would think of that player (from how decorated and
// how long-serving each player who fits is), shown as a ball-knowledge percentage.
function GRD(el,done,hud,sp){let alive=true;
 (async()=>{const D=await pgData(sp);if(!alive)return;if(!D||!D.grid||D.grid.length<80){card(el,'<p>The Daily Grid for this league is still loading. Try again in a few minutes.</p>');return}
  const P=D.grid,T=D.teams,day=B.etDay(),R=daySeed('grid|'+day+'|'+sp);const r=()=>R();
  const cnt={};const bump=(k,lab,fn)=>{(cnt[k]=cnt[k]||{k,lab,fn,n:0}).n++};
  P.forEach(p=>{p.t.forEach(t=>T[t]&&bump('t:'+t,T[t][0],x=>x.t.includes(t)));(p.aw||[]).forEach(a=>bump('aw:'+a,a.replace(/^(AP |NBA |NHL |MLB )/,''),x=>(x.aw||[]).includes(a)));
   (p.led||[]).forEach(a=>bump('led:'+a,`Led the ${LGN[sp]} in ${a}`,x=>(x.led||[]).includes(a)));(p.t5||[]).forEach(a=>bump('t5:'+a,`Top 5 in ${a} in a season`,x=>(x.t5||[]).includes(a)));
   if(p.col)bump('col:'+p.col,`Played college at ${p.col}`,x=>x.col===p.col);if(p.dr&&p.dr[1]===1)bump('r1','First-round pick',x=>x.dr&&x.dr[1]===1);
   if(p.dr&&p.dr[2]<=10&&p.dr[1]===1)bump('top10','Top-10 draft pick',x=>x.dr&&x.dr[1]===1&&x.dr[2]<=10);if(p.dr&&p.dr[1]>=3)bump('late','Drafted in round 3 or later',x=>x.dr&&x.dr[1]>=3);
   if(p.ctry&&p.ctry!=='USA')bump('intl','Born outside the USA',x=>x.ctry&&x.ctry!=='USA');if(p.heis)bump('heis','Won the Heisman',x=>!!x.heis)});
  const C=Object.values(cnt);const teams=C.filter(c=>c.k[0]==='t'&&c.k[1]===':'&&c.n>=12),feats=C.filter(c=>c.k[0]!=='t'||c.k[1]!==':').filter(c=>c.n>=6);
  const fits=(a,b)=>P.filter(p=>a.fn(p)&&b.fn(p));
  let rows,cols,tries=0;
  do{tries++;const tt=[...teams].sort(()=>r()-.5);const ff=[...feats].sort(()=>r()-.5);const nf=r()<.5?1:2;
   rows=tt.slice(0,3);cols=tt.slice(3,3+(3-nf)).concat(ff.slice(0,nf));cols.sort(()=>r()-.5)}
  while(tries<600&&!rows.every(a=>cols.every(b=>fits(a,b).length>=2)));
  if(!rows.every(a=>cols.every(b=>fits(a,b).length>=1))){card(el,'<p>Today\'s grid could not be built for this league. Try another league.</p>');return}
  const key='bfs_grd_'+sp+'_'+day;let S0;try{S0=JSON.parse(localStorage.getItem(key)||'null')}catch(e){}
  const st=S0||{cells:{},left:9,used:[]};let active=null;const save=()=>{try{localStorage.setItem(key,JSON.stringify(st))}catch(e){}};
  const share=(cat,p)=>{const F=fits(cat[0],cat[1]);const tot=F.reduce((s,x)=>s+x.f,0)||1;return p.f/tot};
  const lab=c=>c.k.startsWith('t:')?`<img src="${E(T[c.k.slice(2)][4]||'')}" alt="" onerror="this.remove()"><span>${E(T[c.k.slice(2)][1]||T[c.k.slice(2)][0])}</span>`:`<span>${E(c.lab)}</span>`;
  const finish=()=>{const got=Object.values(st.cells);const pts=got.reduce((s,c)=>s+c.pts,0);const bk=got.length?Math.round(100*got.reduce((s,c)=>s+(1-c.sh),0)/9):0;
   // the finished grid stays on screen: your answers (with how rare each was) and, for squares you missed, the most common answer
   const keep=`<div class="pq grd2"><div class="wdhd">Your grid</div><div class="grdb"><span></span>${cols.map(c=>`<b class="grh">${lab(c)}</b>`).join('')}${rows.map((a,i)=>`<b class="grh">${lab(a)}</b>${cols.map((b,j)=>{const x=st.cells[i+'_'+j];
     if(x)return `<div class="grc2 ok"><b>${E(x.n)}</b><small>${Math.max(1,Math.round(100*x.sh))}% rarity</small></div>`;
     const F=fits(a,b).sort((p,q)=>q.f-p.f);return `<div class="grc2 miss"><small>Most common</small><b>${E(F[0]?F[0].n:'–')}</b><small>${F.length} answer${F.length===1?'':'s'}</small></div>`}).join('')}`).join('')}</div></div>`;
   done(Math.min(200,pts),`${got.length}/9 squares · ball knowledge ${bk}% (rarer answers score more).`,keep)};
  const paint=msg=>{if(!alive)return;const got=Object.values(st.cells),pts=got.reduce((s,c)=>s+c.pts,0);hud(`${LGN[sp]} grid · ${got.length}/9 · score ${pts} · ${st.left} guesses left`);
   el.innerHTML=`<div class="pq grd2"><p class="bmut">${LGN[sp]} · ${E(B.niceDay(day))} · a new grid every day. Name a player who fits the row and the column. Every player since 2004 who led a leaderboard or won an award counts.</p>
    <div class="grdb"><span></span>${cols.map(c=>`<b class="grh">${lab(c)}</b>`).join('')}${rows.map((a,i)=>`<b class="grh">${lab(a)}</b>${cols.map((b,j)=>{const x=st.cells[i+'_'+j];return `<button type="button" class="grc2${x?' ok':''}${active===i+'_'+j?' on':''}" data-c="${i}_${j}"${x?' disabled':''}>${x?`<b>${E(x.n)}</b><small>${Math.max(1,Math.round(x.sh*100))}% rarity</small>`:'?'}</button>`}).join('')}`).join('')}</div>
    ${active?`<div class="gpin"><input id="grq2" placeholder="${E(rows[+active[0]].lab)} + ${E(cols[+active[2]].lab)}" autocomplete="off"><div id="grac2" class="gpac"></div></div>`:`<p class="bmut">Tap a square.</p>`}
    ${msg?`<p class="bmut">${msg}</p>`:''}<div class="pgbtns"><button class="ghost" id="grfin" type="button">${st.left<=0||got.length===9?'See score':'Finish'}</button></div></div>`;
   el.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{active=b.dataset.c;paint()});$('grfin').onclick=finish;
   const q=$('grq2');if(q){q.focus();q.oninput=()=>{const v=q.value.toLowerCase().trim();$('grac2').innerHTML=v.length<2?'':P.filter(p=>p.n.toLowerCase().includes(v)).slice(0,8).map(p=>`<button type="button" data-p="${E(p.n)}">${E(p.n)}</button>`).join('');
    $('grac2').querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{const p=P.find(x=>x.n===b.dataset.p),[i,j]=active.split('_').map(Number);st.left--;
     if(st.used.includes(p.n)){paint('Already used.');save();return}
     if(rows[i].fn(p)&&cols[j].fn(p)){const sh=share([rows[i],cols[j]],p);const pts=10+Math.round(12*(1-sh));st.cells[active]={n:p.n,sh,pts};st.used.push(p.n);active=null;save();
      if(Object.keys(st.cells).length===9||st.left<=0){paint(`${p.n} fits.`);setTimeout(finish,900)}else paint(`${p.n} fits: ${Math.max(1,Math.round(sh*100))}% rarity.`)}
     else{active=null;save();if(st.left<=0){paint(`${p.n} doesn't fit. Out of guesses.`);setTimeout(finish,900)}else paint(`${p.n} doesn't fit that square.`)}})}}};
  paint()})();return {stop(){alive=false}}}

// ---- Pick'em: today's games across sports, saved on this device; checked once the games finish. The record is right-wrong
const PK_='bfs_pickrec',pickRec=()=>{const r=LS(PK_)||{};return (r.w||0)+(r.l||0)?`${r.w||0}-${r.l||0}`:''};
async function gradePicks(){const R=Object.assign({w:0,l:0,seen:{}},LS(PK_)||{}),seen=R.seen||{};let days=[];try{days=Object.keys(localStorage).filter(k=>/^bfs_picks_\d{8}$/.test(k)).map(k=>k.slice(10)).filter(d=>d<=B.etDay()).sort().slice(-10)}catch(e){}
 const last=[];for(const d of days){const P=LS('bfs_picks_'+d)||{},by={};for(const k in P)if(!seen[d+k]){const i=k.indexOf(':');(by[k.slice(0,i)]=by[k.slice(0,i)]||[]).push(k)}
  for(const s in by){const gs=await B.scoreboard(s,d).catch(()=>null);if(!gs)continue;for(const k of by[s]){const g=gs.find(x=>String(x.id)===k.slice(k.indexOf(':')+1));if(!g||!g.done||!g.h||!g.a)continue;const hs=+g.h.score,as=+g.a.score;if(!Number.isFinite(hs+as))continue;const w=g.h.win?'h':g.a.win?'a':hs>as?'h':as>hs?'a':'d',ok=P[k]===w;if(w==='d'&&!B.isSoc(s)){seen[d+k]=1;continue}seen[d+k]=1;R[ok?'w':'l']++;last.push([ok,`${g.a.ab||g.a.n} ${as}, ${g.h.ab||g.h.n} ${hs}`])}}}
 R.seen=Object.fromEntries(Object.entries(seen).slice(-400));LS(PK_,R);return {...R,last}}
function PICK(el,done,hud){let alive=true;
 (async()=>{let miss=0;const day=B.etDay(),L=['nba','nhl','nfl','ncaaf','ncaam','mlb','wnba','epl','laliga','bund','seriea','ligue1','mls'];
  const boards=await Promise.all(L.map(async s=>{const [G,D]=await Promise.all([B.scoreboard(s,day).catch(()=>{miss++;return []}),B.data(s).catch(()=>null)]);return G.filter(g=>g.h&&g.a&&g.state==='pre').slice(0,8).map(g=>({s,g,D}))}));
  const games=boards.flat().slice(0,30);const key='bfs_picks_'+day,mine=LS(key)||{};
  const odds=x=>{if(B.isSoc(x.s)){const o=B.bfsOdds3(x.s,x.g,x.D);return o?{h:o.h,a:o.a,d:o.d}:null}const p=B.bfsOdds(x.s,x.g,x.D);return p==null?null:{h:p,a:1-p}};
  let GR=null;gradePicks().then(r=>{GR=r;paint()}).catch(()=>{});
  const paint=()=>{if(!alive)return;hud(`${Object.keys(mine).length} picks today${pickRec()?' · '+pickRec():''}`);
   card(el,`<p class="bmut">Pick the winner of each game before it starts. Your picks are checked when the games finish.${pickRec()?` Your record: <b>${pickRec()}</b>.`:''}</p>${GR&&GR.last.length?`<p class="bmut">Since last time: ${GR.last.slice(-8).map(([ok,t])=>`${ok?'✓':'✗'} ${E(t)}`).join(' · ')}</p>`:''}
   <div class="pklist">${games.map(x=>{const o=odds(x),g=x.g,k=x.s+':'+g.id,cur=mine[k];const side=(t,p,w)=>`<button type="button" class="pkb${cur===w?' on':''}" data-k="${k}" data-w="${w}"><img src="${E(t.logo||'')}" alt="" onerror="this.remove()"><b>${E(t.ab||t.n)}</b><small>${p!=null?Math.round(p*100)+'%':''}</small></button>`;
    return `<div class="pkg"><small>${E(B.SP[x.s].s||B.SP[x.s].n)} · ${new Date(g.date).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</small><div class="pkrow">${side(g.a,o&&o.a,'a')}${o&&o.d!=null?`<button type="button" class="pkb pkd${cur==='d'?' on':''}" data-k="${k}" data-w="d"><b>Draw</b><small>${Math.round(o.d*100)}%</small></button>`:''}${side(g.h,o&&o.h,'h')}</div></div>`}).join('')||(miss?'<p>The schedules did not load. Check your connection, close this and open it again.</p>':'<p>No games left to pick today. Come back tomorrow.</p>')}</div>
   <div class="pgbtns"><button class="btn" id="pkdone" type="button">Save picks</button></div>`);
   el.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{const g_=games.find(x=>x.s+':'+x.g.id===b.dataset.k);if(g_&&new Date(g_.g.date)<=new Date()){toast('That game has started, so its pick is locked.','bad');return}mine[b.dataset.k]=b.dataset.w;LS(key,mine);paint()});
   $('pkdone').onclick=()=>{closeGame();toast(`Saved ${Object.keys(mine).length} picks. They are checked when the games finish.`,'good')}};
  paint()})();return {stop(){alive=false}}}
const GAMES={hl:withSport(HL),gp:oneLeague(GPW,'Guess the Player: pick a league'),tr:withSport(TR),gr:oneLeague(GRD,'Daily Grid: pick a league'),pick:PICK};
// this file loads after the first page is drawn: if that page was the quizzes, draw it again now that they exist
if(st.sport==='play'&&document.body.dataset.tab==='hub')B.refresh();
})();
