/* BFS Live Desk: articles written in your browser the moment something happens, straight from ESPN's live feeds, so nothing waits for the
   hourly jobs. Two kinds:
   - recap: a final. Who won and how, the players who decided it, what BFS expected and what comes next (from the game's own box score)
   - wire: a report that just broke. ESPN's headline, credited and linked, with what BFS knows about the player and his team
   The desk sits on top of the News pages and brings itself up to date every minute while the page is open. */
(()=>{
const B=BFS,SP=B.SP,E=BFSC.esc,st=B.st,$=id=>document.getElementById(id);
const pc=p=>Math.round(p*100)+'%',HOURS={nfl:3.2,ncaaf:3.5,nba:2.4,wnba:2.2,ncaam:2.1,nhl:2.6,mlb:2.9},COLL=s=>!!(SP[s]||{}).coll;
const the=(s,t)=>COLL(s)||B.isSoc(s)?t.s:'the '+t.s,The=(s,t)=>{const x=the(s,t);return x[0].toUpperCase()+x.slice(1)},poss=n=>n+(/s$/.test(n)?"'":"'s"),are=s=>COLL(s)||B.isSoc(s)?'is':'are';
const seed=k=>{let h=7;for(const c of String(k))h=(h*31+c.charCodeAt(0))>>>0;return h},pick=(k,...o)=>o[seed(k)%o.length];
const list=L=>L.length<2?L.join(''):L.slice(0,-1).join(', ')+' and '+L[L.length-1];
const ago=t=>{const m=Math.max(1,Math.round((Date.now()-t)/6e4));return m<60?m+'m':m<1440?Math.round(m/60)+'h':Math.round(m/1440)+'d'};
// what counts as a rout or a nail-biter in each sport
const BIG={nba:20,wnba:18,ncaam:20,nfl:21,ncaaf:24,nhl:4,mlb:7},CLOSE={nba:4,wnba:4,ncaam:4,nfl:4,ncaaf:4,nhl:1,mlb:1};
function verb(s,k,m,p,shut){const so=B.isSoc(s);if(p!=null&&p<.36)return pick(k,'stun','upset');if(m>=(so?3:BIG[s]||20))return pick(k,'rout','run away from');if(m<=(so?1:CLOSE[s]||4))return pick(k,'edge','hold off','get past');if(shut)return 'shut out';return pick(k,'beat','take down')}
const one=(s,v)=>COLL(s)||B.isSoc(s)?({beat:'beats',edge:'edges',rout:'routs',stun:'stuns',upset:'upsets','hold off':'holds off','get past':'gets past','take down':'takes down','run away from':'runs away from','shut out':'shuts out'})[v]||v:v;
const past={beat:'beat',edge:'edged',rout:'routed',stun:'stunned',upset:'upset','hold off':'held off','get past':'got past','take down':'took down','run away from':'ran away from','shut out':'shut out'};
const title=(s,g,w,l,p)=>{const v=verb(s,g.id,Math.abs(w.score-l.score),p,+l.score===0&&['nfl','ncaaf','nhl','mlb'].includes(s));return {v,t:`${COLL(s)||B.isSoc(s)?w.s:w.s} ${one(s,v)} ${l.s}, ${w.score}-${l.score}`}};

// ---------------------------------------------------------------- the desk's items
const NEWSY=/\b(trad(e|ed|ing)|sign(s|ed|ing)?|agree[sd]?|extension|contract|out for|season-ending|injur\w*|tear|torn|surgery|sprain|fracture|concussion|ruled out|IR\b|fire[sd]?|firing|hire[sd]?|hiring|suspen\w+|retir\w+|release[sd]?|waive[sd]?|activat\w+|returns?|debut|record|named|promot\w+|call(s|ed) up|clinch\w*|eliminat\w*|bench\w*|start(s|ing)? (at )?(qb|quarterback))\b/i,
 NOT=/\b(dies|died|death|killed|obituary|betting|odds|picks|fantasy|mock draft|power rankings|how to watch|best bets|quiz|grades)\b/i;
async function finals(sports){const today=B.etDay(),h=+new Date().toLocaleString('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}),days=h<14?[today,B.addDays(today,-1)]:[today];
 const L=await Promise.all(sports.filter(s=>s!=='mma'&&s!=='boxing').map(async s=>{const D=SP[s].team?await B.data(s):null,top=new Set((D&&D.order||[]).slice(0,25));const G=(await Promise.all(days.map(d=>B.scoreboard(s,d).catch(()=>[])))).flat();
  return G.filter(g=>g.state==='post'&&g.done!==false&&g.h&&g.a&&g.h.score!=null&&(!SP[s].coll||g.h.rank||g.a.rank||top.has(g.h.id)||top.has(g.a.id))).map(g=>{const H=+g.h.score,A=+g.a.score,tie=H===A,W=H>=A?g.h:g.a,Lo=H>=A?g.a:g.h,ph=B.isSoc(s)?null:B.bfsOdds(s,g,D),pw=ph==null?null:H>=A?ph:1-ph;
   const w={s:W.n,score:Math.max(H,A)},l={s:Lo.n,score:Math.min(H,A)};return {k:'recap',id:`${s}/${g.id}`,sp:s,at:Math.min(Date.now(),+new Date(g.date)+(HOURS[s]||2)*36e5),live:1,logo:W.logo,ab:W.ab,t:tie?`${w.s} and ${l.s} draw ${H}-${A}`:title(s,g,w,l,pw).t+(/OT|SO|\/1\d|extra/i.test(g.detail||'')?/SO/.test(g.detail)?' in a shootout':s==='mlb'?' in extra innings':' in overtime':''),up:pw!=null&&pw<.36}})}));
 return L.flat()}
async function wires(sports){const L=await Promise.all(sports.filter(s=>s!=='boxing').map(s=>B.headlines(s,25,6e4).catch(()=>[])));
 return L.flat().filter(h=>h.id&&h.type!=='Media'&&Date.now()-new Date(h.at)<432e5&&NEWSY.test(h.t)&&!NOT.test(h.t)).map(h=>({k:'wire',id:`${h.sport}/${h.id}`,sp:h.sport,at:+new Date(h.at),t:h.t,img:h.img,brk:Date.now()-new Date(h.at)<72e5}))}
let SEEN=null;
async function items(sports){const [a,b]=await Promise.all([finals(sports),wires(sports)]);const u=new Set();return a.concat(b).filter(x=>!u.has(x.id)&&u.add(x.id)).sort((x,y)=>y.at-x.at)}
const row=(x,neu)=>`<a class="ldr${neu?' new':''}" href="#${x.k}/${E(x.id)}"><time>${ago(x.at)}</time><span class="ldi">${x.k==='recap'?B.logo(x.logo,x.ab):x.img?`<img src="${E(x.img)}" alt="" loading="lazy" onerror="this.remove()">`:''}</span><span><small><b>${E((SP[x.sp]||{}).s||(SP[x.sp]||{}).n||x.sp)}</b> · ${x.k==='recap'?(x.up?'Upset':'Final'):x.brk?'<b class="ldb">Breaking</b>':'Report'}</small><b>${E(x.t)}</b></span></a>`;
function draw(L){const n=st.ldmore?18:6,fresh=x=>SEEN&&!SEEN.has(x.id),h=L.length?`<div class="ldh"><h3><i class="lddot"></i>Live Desk</h3><small class="bmut">Written as it happens · updates by itself</small></div><div class="ldg">${L.slice(0,n).map(x=>row(x,fresh(x))).join('')}</div>${L.length>n?'<button type="button" class="ghost ldm" onclick="BFS.st.ldmore=1;BFS.desk()">More from the desk</button>':''}`:'';SEEN=new Set(L.map(x=>x.id));return h}
let T=0,CUR=[];
B.desk=async(sports,req)=>{if(sports)CUR=sports;clearTimeout(T);const mine=()=>$('ndesk')&&document.body.dataset.tab==='hub'&&st.view==='news'&&(req==null||req===st.req);
 if(!document.hidden){const L=await items(CUR).catch(()=>null);if(!mine())return;if(L){const h=draw(L),el=$('ndesk');el.innerHTML=h;el.hidden=!h}}
 T=setTimeout(()=>{if(mine())B.desk(null,req)},6e4)};

// ---------------------------------------------------------------- a final, written up
const page=(sp,k,t,dek,at,body,foot)=>B.ov(`<article class="bart"><div class="bsp">${E((SP[sp]||{}).n||sp)} · ${k}</div><h1>${E(t)}</h1>${dek?`<p class="bdek">${E(dek)}</p>`:''}<div class="bby"><span class="bbyl">BFS</span><span><b>BFS Live Desk</b><small class="bmut">${E(new Date(at).toLocaleString(undefined,k==='Recap'?{month:'long',day:'numeric'}:{month:'long',day:'numeric',hour:'numeric',minute:'2-digit'}))}</small></span></div>${body}<p class="bmut bfoot">${foot}</p></article>`,'story');
const P=t=>t?`<p>${t}</p>`:'',N=n=>n.toLocaleString('en-US'),num=v=>{const m=String(v??'').replace(/,/g,'').match(/-?[\d.]+/);return m?parseFloat(m[0]):null};
const KEYS={nba:['FG%','3PT%','Rebounds','Turnovers','Points in Paint','Fast Break Points'],nfl:['Total Yards','Yards per Play','Turnovers','Possession','3rd down efficiency','Sacks-Yards Lost'],nhl:['Shots','Power Play Goals','Power Play Percentage','Hits','Faceoffs Won'],mlb:['H','HR','LOB']};KEYS.wnba=KEYS.ncaam=KEYS.nba;KEYS.ncaaf=KEYS.nfl;
const PER=(s,i)=>s==='nhl'?['first period','second period','third period'][i]:s==='ncaam'?['first half','second half'][i]:['nba','wnba','nfl','ncaaf'].includes(s)?['first quarter','second quarter','third quarter','fourth quarter'][i]:null;
// how the score moved: the winner's deepest hole, the lead changes and when the winner went ahead for good
function flow(d,wh){const L=(d.scoringPlays||[]).length?d.scoringPlays:(d.plays||[]);let hole=0,ch=0,last=0,go=null,prev=0;for(const x of L){if(x.homeScore==null||x.awayScore==null)continue;const m=(x.homeScore-x.awayScore)*(wh?1:-1);if(m<hole)hole=m;const s=Math.sign(m);if(s&&last&&s!==last)ch++;if(s)last=s;if(m>0&&prev<=0)go=x;prev=m}return {hole:-hole,ch,go,n:L.length}}
const unit=s=>['nba','wnba','ncaam','nfl','ncaaf'].includes(s)?'points':s==='mlb'?'runs':'goals';
async function summary(sport,id){const r=await fetch(`https://site.api.espn.com/apis/site/v2/sports/${SP[sport].e}/summary?event=${encodeURIComponent(id)}`);if(!r.ok)throw 0;return r.json()}
B.recap=async(sport,id)=>{B.ov('<div class="bload">Writing the recap…</div>','story');let d;try{d=await summary(sport,id)}catch(e){B.ov('<div class="panel">ESPN\'s report of this game did not load. Try again in a moment.</div>','story');return}
 const D=SP[sport].team?await B.data(sport):null,c=((d.header||{}).competitions||[])[0]||{},ty=(c.status||{}).type||{},T={};if(ty.state!=='post'||!(c.competitors||[]).length){location.replace('#g/'+sport+'/'+id);return}
 (c.competitors||[]).forEach(x=>{const m=x.team;T[x.homeAway]={id:B.tid(sport,m),eid:String(m.id),ab:m.abbreviation,n:m.displayName,s:COLL(sport)?m.location||m.displayName:m.shortDisplayName||m.name||m.displayName,logo:(m.logos||[{}])[0].href||m.logo,score:+x.score,rec:((x.record||[]).find(r=>r.type==='total')||(x.record||[])[0]||{}).summary,ls:(x.linescores||[]).map(l=>num(l.displayValue??l.value)),home:x.homeAway==='home'}});
 const h=T.home,a=T.away,tie=h.score===a.score,w=h.score>=a.score?h:a,l=w===h?a:h,g={id,h:{...h},a:{...a},neutral:c.neutralSite,date:c.date},so=B.isSoc(sport),k=id,m=w.score-l.score;
 const ph=so?null:B.bfsOdds(sport,g,D),pw=ph==null?null:w===h?ph:1-ph,o3=so&&D?B.bfsOdds3(sport,g,D):null,V=title(sport,g,w,l,pw),np=w.ls.length,reg={nba:4,wnba:4,nfl:4,ncaaf:4,ncaam:2,nhl:3,mlb:9}[sport]||99,ot=np>reg,shoot=/SO/.test(ty.shortDetail||''),F=flow(d,w===h),u=unit(sport),B1=t=>`<b>${E(t)}</b>`,ven=((d.gameInfo||{}).venue||{}).fullName;
 const tt=tie?`${h.s} and ${a.s} draw ${h.score}-${a.score}`:V.t+(shoot?' in a shootout':ot?sport==='mlb'?` in ${np} innings`:' in overtime':'');
 // 1. the result
 let p1=tie?`${B1(The(sport,h))} and ${B1(the(sport,a))} finished level at ${h.score}-${a.score}${ven?' at '+E(ven):''}.`:`${B1(The(sport,w))} ${past[V.v]} ${B1(the(sport,l))} ${w.score}-${l.score}${shoot?' in a shootout':ot?sport==='mlb'?` in ${np} innings`:' in overtime':''}${ven?`${w.home?' at home, at ':' at '}${E(ven)}`:''}.`;
 if(w.rec&&l.rec&&!tie)p1+=` ${The(sport,w)} ${are(sport)} ${E(w.rec)} now, and ${the(sport,l)} ${are(sport)} ${E(l.rec)}.`;
 // 2. how it went
 const how=[];const big={nba:12,wnba:11,ncaam:11,nfl:10,ncaaf:11,nhl:2,mlb:3}[sport]||(so?1:9e9);
 if(!tie&&F.hole>=big)how.push(so||sport==='nhl'||sport==='mlb'?`They had to come from ${F.hole} ${F.hole===1?u.slice(0,-1):u} down to do it`:`They trailed by as many as ${F.hole} and came all the way back`);
 else if(!tie&&F.n>3&&F.hole===0&&m>=(CLOSE[sport]||1)*2)how.push(pick(k,'They never trailed','They led from the first score to the last'));
 if(F.ch>=(['nba','wnba','ncaam'].includes(sport)?10:4))how.push(`the lead changed hands ${F.ch} times`);
 let q='';if(!tie&&PER(sport,0)&&np>=2){const df=w.ls.slice(0,reg).map((v,i)=>[v-(l.ls[i]||0),i]).sort((x,y)=>y[0]-x[0])[0];if(df&&df[0]>=Math.max(2,m*.5)&&df[0]>=(sport==='nhl'?2:6))q=`The ${PER(sport,df[1])} decided it: ${the(sport,w)} won it ${w.ls[df[1]]}-${l.ls[df[1]]||0}.`}
 const fg=F.go;let win='';if(!tie&&fg&&fg.text&&['nfl','ncaaf','nhl','mlb'].includes(sport)||so&&!tie&&fg&&fg.text)win=`The score that put ${the(sport,w)} ahead for good: ${E(String(fg.text).replace(/\s+/g,' ').replace(/[.\s]+$/,''))}${fg.period&&fg.period.number&&PER(sport,fg.period.number-1)?`, in the ${PER(sport,fg.period.number-1)}`:''}.`;
 const p2=[how.length?how.join(', and ').replace(/^./,z=>z.toUpperCase())+'.':'',q,win].filter(Boolean).join(' ');
 // 3. the players
 const lead=t=>{const x=(d.leaders||[]).find(z=>String((z.team||{}).id)===t.eid);const by={};((x&&x.leaders)||[]).filter(z=>(z.leaders||[]).length).slice(0,4).forEach(z=>{const y=z.leaders[0],at=y.athlete||{};if(at.displayName)(by[at.displayName]=by[at.displayName]||{id:at.id,v:[]}).v.push(['nfl','ncaaf','mlb'].includes(sport)?String(y.displayValue||''):`${y.displayValue||''} ${String(z.displayName||z.name||'').toLowerCase()}`.trim().replace(/^(1 \S+)s$/,'$1'))});return Object.entries(by)};
 const say=t=>{const L=lead(t).slice(0,3);return L.length?list(L.map(([n,x])=>`<a href="#p/${sport}/${E(x.id)}"><b>${E(n)}</b></a> (${E(x.v.join(', '))})`)):''},lw=say(w),ll=say(l);
 const p3=[lw?`${pick(k+'l','Leading the way for','The best of it for','Out front for')} ${the(sport,w)}: ${lw}.`:'',ll?`For ${the(sport,l)}: ${ll}.`:''].filter(Boolean).join(' ');
 // 4. the numbers under it
 const bt=((d.boxscore||{}).teams||[]),get=(t,x)=>{const b=bt.find(z=>String((z.team||{}).id)===t.eid);const s=((b&&b.statistics)||[]).find(z=>[z.label,z.abbreviation,z.name].includes(x)||(z.label||'').toLowerCase()===x.toLowerCase());return s&&s.displayValue},rows=(so?['Possession','SHOTS','ON GOAL','Corner Kicks','Fouls']:KEYS[sport]||[]).map(x=>[x,get(w,x),get(l,x)]).filter(r=>r[1]!=null&&r[2]!=null);
 const tb=rows.length>1?`<h3>By the numbers</h3><div class="btw"><table class="bxt"><thead><tr><th></th><th>${E(w.ab)}</th><th>${E(l.ab)}</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${E(r[0][0].toUpperCase()+r[0].slice(1).replace(/^HOTS|^N GOAL/,z=>z.toLowerCase()))}</td><td>${E(r[1])}</td><td>${E(r[2])}</td></tr>`).join('')}</tbody></table></div>`:'';
 // 5. what BFS expected, and what is next
 let p5='';if(pw!=null)p5=pw<.36?`BFS gave ${the(sport,w)} only a ${pc(pw)} chance before the game, so this one goes down as an upset.`:pw>.64?`BFS had ${the(sport,w)} as ${pw>.8?'heavy ':''}favorites at ${pc(pw)}.`:pw<.46?`BFS leaned the other way: it gave ${the(sport,w)} ${pc(pw)}.`:pw>.54?`BFS leaned toward ${the(sport,w)}, at ${pc(pw)}.`:`BFS saw a coin flip coming: it had ${the(sport,w)} at ${pc(pw)}.`;
 else if(o3){const v=tie?o3.d:w===h?o3.h:o3.a;if(v!=null)p5=`Before kickoff BFS gave ${tie?'a draw':'this result'} ${pc(v)}.`}
 const pr=t=>D&&D.teams&&D.teams[t.id],nx=t=>{const n=D&&(D.next||[]).find(z=>(z.h===t.id||z.a===t.id)&&String(z.id)!==String(id)&&z.state!=='post');if(!n)return '';const ho=n.h===t.id,o=D.teams[ho?n.a:n.h];if(!o)return '';const p=so?null:n.p==null?null:ho?n.p:1-n.p;return `${The(sport,t)} ${COLL(sport)||so?'plays':'play'} ${COLL(sport)||so?E(o.s||o.n):'the '+E(o.s||o.n)} next, ${ho?'at home':'on the road'}${p!=null?` (BFS: ${pc(p)} to win)`:''}.`};
 const pw_=[w,l].map(t=>pr(t)?`${the(sport,t)} No. ${pr(t).rk}`:'').filter(Boolean),p6=(pw_.length===2?`BFS Power has ${pw_[0]} and ${pw_[1]}. `:'')+[nx(w),nx(l)].filter(Boolean).join(' ');
 const S=(d.seasonseries||[])[0],p7=S&&S.summary&&!so&&!/^Series/.test(S.summary)?E(S.summary)+'.':'';
 page(sport,'Recap',tt,tie?'':pw!=null&&pw<.36?`BFS gave them ${pc(pw)} before the game.`:how[0]?how[0].replace(/^./,z=>z.toUpperCase())+'.':'',Math.min(Date.now(),+new Date(c.date)+(HOURS[sport]||2)*36e5),
  P(p1+(p2?' '+p2:''))+P(p3)+tb+(p5||p6||p7?`<h3>What it means</h3>`:'')+P([p5,p7].filter(Boolean).join(' '))+P(p6)+`<p><a class="ghost" href="#g/${sport}/${E(id)}">Full box score</a></p>`,'Written by BFS from ESPN\'s official box score as soon as the game went final. The win chances are BFS\'s own, from before the game.')};

// ---------------------------------------------------------------- a report, with what BFS knows
B.wire=async(sport,id)=>{const H=await B.headlines(sport,25).catch(()=>[]),x=H.find(z=>String(z.id)===String(id));if(!x){location.replace(`#s/${sport}/news`);return}
 const [D,R]=await Promise.all([SP[sport].team?B.data(sport):null,B.PRANKS&&B.PRANKS.includes(sport)?B.data('pr_'+sport):null]),C=[],[he,his,him]=sport==='wnba'?['she','her','her']:['he','his','him'];
 const team=t=>D&&D.teams&&(D.teams[t]||Object.values(D.teams).find(z=>z.eid===t)),abT=ab=>D&&Object.entries(D.teams||{}).find(([,z])=>z.ab===ab),shown=new Set();
 for(const p of (x.p||[]).slice(0,3)){const r=R&&R.players.find(z=>String(z.e)===String(p.id));if(!r)continue;const at=abT(r.t),m=at&&at[1];if(at)shown.add(at[0]);const L=R.cols.map((c,i)=>[c,r.st[i]]).filter(([c,v])=>v!=null&&(!c.g||String(c.g).split(',').includes(r.g)||r.g.startsWith(c.g))).slice(0,6);
  C.push(`<section class="panel wpl"><a class="bph" href="#p/${sport}/${E(p.id)}"><span class="bface"><img src="https://a.espncdn.com/i/headshots/${SP[sport].hs||'nba'}/players/full/${E(p.id)}.png" alt="" onerror="this.remove()"></span><b>${E(r.n)}</b><small class="bmut">${E(m?m.n:r.t)}</small></a><div class="bstat">${L.map(([c,v])=>`<div><small>${E(c.n)}</small><b>${E((+v).toFixed(c.d||0))}</b></div>`).join('')}</div><p>${E(r.n)} is <b>No. ${r.rk||r.rp}</b> ${r.rk?'in the league':`at ${his} position`} in BFS's player rankings${r.rks?`, and No. ${r.rks} on this season alone`:''}${r.out?`. ESPN lists ${him} as ${E(String(r.out).toLowerCase())}`:''}.</p></section>`)}
 const TL=[...new Set([...shown,...(x.tm||[]).map(t=>sport==='nfl'?(abT(({WSH:'WAS',LAR:'LA'})[t.ab]||t.ab)||[])[0]:team(String(t.id))?String(t.id):null).filter(Boolean)])].slice(0,2),out=TL.map(t=>{const m=D.teams[t],n=(D.next||[]).find(g=>g.h===t||g.a===t),ho=n&&n.h===t,o=n&&D.teams[ho?n.a:n.h],p=n&&n.p!=null?(ho?n.p:1-n.p):null;
  return `<p><a href="#team/${sport}/${E(t)}"><b>${E(m.n)}</b></a>: ${E(m.rec)}, No. ${m.rk} in BFS Power${o?`. Next: ${ho?'home to':'at'} ${E(o.n)}${p!=null?`, where BFS gives them ${pc(p)}`:''}`:''}.</p>`}).join('');
 page(sport,Date.now()-new Date(x.at)<72e5?'<b class="ldb">Breaking</b>':'Report',x.t,'',x.at,`${x.img?`<img class="wimg" src="${E(x.img)}" alt="" onerror="this.remove()">`:''}<p>ESPN reports: “${E(x.t)}” ${x.by?`The story is by ${E(x.by)}. `:''}<a href="${E(x.u)}" target="_blank" rel="noopener">Read the full report on ESPN →</a></p>${C.length?`<h3>${C.length>1?'The players':`Who ${he} is this season`}</h3>`+C.join(''):''}${out?`<h3>${TL.length>1?'The teams':C.length?his[0].toUpperCase()+his.slice(1)+' team':'The team'}</h3>`+out:''}`,'The headline is ESPN\'s, quoted and linked. Every number is BFS\'s. When more outlets report the same story, BFS\'s news desk writes the full explainer.')};
})();
