/* BFS Play: skill games for every sport that earn account points, My Player (your own player in each sport, his upgrades and his
   seasons) and the leaderboards. Nothing is for sale: points only count on the boards.
   Points live in Firestore (wallets/{uid}); the database rules (firestore.rules) are what keep them honest: a play can
   pay at most what its game allows, no faster than a real play takes. Until those rules are live, games run in practice mode (scores show, no points are saved).
   Loaded after bfs_social.js: it uses the page's account and Firestore helpers (ACC, PROF, FSB, fsName, fsFetch...). */
(()=>{
const B=BFS,E=esc,st=B.st,$=id=>document.getElementById(id);
// ------------------------------------------------------------------ the games (max = most points one play can pay;
// gap = seconds a real play takes at least; both are also in firestore.rules)
const G={
 bb:{n:'BFS Baseball',sp:'mlb',c:"Hit, pitch and run your own club through full games.",w:'3 to 9 innings',k:'arcade',max:100,gap:120,np:1,d:'3D. Run your own club: hit, pitch and play full games of 3, 5 or 9 innings, train your players, sign free agents and climb four leagues.'},
 ft:{n:'Around the World',sp:'nba',c:"Shoot from ten spots, or play One on One.",w:'6 ways to play',k:'arcade',max:100,gap:25,d:'3D. Ten spots, free-throw line to the logo. Hold to rise, keep your aim on the rim against the drift, release in the green. Plus a career with 12 events a season, upgrades, a daily challenge, a 3-point contest and Heat check.'},
 pk:{n:'Penalty Shootout',sp:'soccer',c:"Pick your corner and beat the keeper. Then be the keeper.",w:'5 ways to play',k:'arcade',max:100,gap:25,d:'3D. Five penalties against keepers with their own styles. Read his lean, pick your corner, strike it clean. Plus a career with 12 events a season, upgrades, a daily challenge, a cup you play at both ends, and a mode where you are the keeper.'},
 hr:{n:'Home Run Derby',sp:'mlb',c:"Read the pitch, put the bat on it, hit it out.",w:'5 ways to play',k:'arcade',max:100,gap:25,d:'3D. Ten pitches under the lights. Read the pitch, tap where it crosses the plate and time the swing. Plus a career with 12 events a season, upgrades, a daily challenge, a knockout bracket and a seven-outs mode.'},
 dr:{n:'BFS Football',sp:'nfl',c:"You are the quarterback. Pick a play, read it, throw it.",w:'5 ways to play',k:'arcade',max:100,gap:60,np:1,d:'3D. You are the quarterback: pick a play, read the coverage, throw it as he comes open, then run with it. Eleven against eleven, with real routes and coverages. A 12-event career, upgrades, a two-minute drill, fourth and long, and a drive of the day.'},
 fg:{n:'Field Goal',sp:'nfl',c:"Aim into the wind and kick from up to 60 yards.",w:'5 ways to play',k:'arcade',max:100,gap:25,d:'3D. Eight kicks from 25 to 60 yards. Aim into the wind, swing for power, then tap the accuracy needle. Plus a career with 12 events a season, upgrades, a daily challenge, sudden death and a long-ball mode.'},
 bx:{n:'Title Fight',sp:'box',c:"Jab, slip, counter. Box a computer opponent, or somebody real.",w:'4 ways to play',k:'arcade',max:100,gap:60,d:'3D boxing. Three rounds: find your range, throw in combinations, block, slip and counter, and mind your breath. Body shots slow him down, a clean counter can drop him. A 12-event career, upgrades, a daily fight, a gauntlet, and live fights online.'},
 so:{n:'Shootout',sp:'nhl',c:"Deke the goalie and flick it past him.",w:'5 ways to play',k:'arcade',max:100,gap:20,d:'3D. Five breakaways. Deke to make the goalie bite, settle, then flick a clean shot to the open spot. Plus a career with 12 events a season, upgrades, a daily challenge, sudden death and style points.'},
 fd:{n:'Flappy Dunk',sp:'nba',c:"Tap to bounce the ball through every hoop.",k:'arcade',max:100,gap:20,np:1,d:'Tap to bounce the ball through each hoop. Swishes count double; three in a row and you are on fire.'},
 hl:{n:'Higher or Lower',sp:'all',c:"Two real numbers. Is the next one higher or lower?",k:'know',max:150,gap:20,d:'Pick a sport. Two real numbers at a time, from this season and from great single seasons back to 2004: higher or lower? 10 a right answer, up to 15 in a row.'},
 gp:{n:'Guess the Player',sp:'all',c:"Find the player in eight guesses.",w:'Daily puzzle',k:'know',max:100,gap:20,d:'Like Weddle: guess a player, and each guess shows how close you are (team, conference, division, position, age, number). Current players, all-time player-seasons, or the daily puzzle. Eight guesses.'},
 tr:{n:'Trivia Blitz',sp:'all',c:"Ten questions in 90 seconds.",k:'know',max:100,gap:30,d:'Pick a sport. 10 questions from thousands: champions and MVPs back to 1980, World Cups back to 1930, Heisman winners, stat leaders and awards back to 2004, where players went to college, were born and were drafted, and this season\'s numbers. 90 seconds, and no repeats until you\'ve seen them all.'},
 gr:{n:'Daily Grid',sp:'all',c:"Fill the 3×3 with players who fit both clues.",w:'New every day',k:'know',max:200,gap:72000,d:'Pick a league: a new 3x3 grid every day of teams, awards, league leads, colleges and draft spots. Rarer right answers score more.'},
 pick:{n:"Pick'em",sp:'all',c:"Pick today's winners. Upsets pay more.",k:'predict',srv:1,d:"Pick today's winners. A right pick pays more the less BFS believed in it (up to 40 a game)."},
};
const KINDS=[['arcade','Arcade','Timing and aim. Pure skill, from a minute a game to a full nine innings.'],['know','Know your stuff','Built from BFS\'s real, current numbers.'],['predict','Predict','Picks on real games, scored when they finish.']];
const SPI=s=>`<svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON[s]||B.ICON.all}</svg>`;

// ------------------------------------------------------------------ profile looks. There used to be a shop; what members got there is still
// theirs to wear, so these stay drawn. id = category_name_number
// Tiers go by price; GOAT items take about a thousand perfect games, so very few people will ever own one.
const SHOP=[
 ['av','Avatars','Animated BFS avatars for your profile and posts',[['spraycan',500,'Spray can'],['sneaker',700,'Kicks'],['boombox',900,'Boombox'],['hoop',1200,'Swish'],['puck',1200,'Snipe'],['cap',1500,'Ball cap'],['headphones',2000,'Pregame'],['flame',2500,'Heat check'],['bolt',3000,'Lightning'],['shades',4000,'Too cool'],['rocket',6000,'Liftoff'],['trophy',8000,'Hardware'],['crown',12000,'Crown'],['comet',15000,'Comet'],['wings',20000,'Wings'],['diamond',30000,'Diamond'],['phoenix',45000,'Phoenix'],['goat',100000,'GOAT']]],
 ['fr','Frames','A ring around your avatar everywhere it shows',[['tape',500,'Caution tape'],['neon',900,'Neon'],['spray',1500,'Spray ring'],['ice',2500,'Frostbite'],['glitch',4000,'Misprint'],['fire',7000,'On fire'],['gold',12000,'Gold chain'],['rainbow',25000,'Prism'],['diamond',40000,'Ice out'],['goat',75000,'GOAT ring']]],
 ['ne','Name effects','How your username looks in Community',[['neon',800,'Neon sign'],['spray',1200,'Spray tag'],['ice',2000,'Ice cold'],['glitch',3000,'Misprint'],['chrome',6000,'Chrome'],['gold',12000,'Gold'],['rainbow',20000,'Prism'],['fire',30000,'Flames'],['goat',90000,'GOAT']]],
 ['tt','Titles','A word after your name',[['rookie',300,'Rookie'],['starter',500,'Starter'],['gymrat',700,'Gym Rat'],['scout',900,'Scout'],['sixth',1200,'Sixth Man'],['coach',2000,'Coach'],['sharp',3500,'Sharp'],['closer',5000,'Closer'],['allstar',8000,'All-Star'],['oracle',12000,'Oracle'],['mvp',20000,'MVP'],['hof',35000,'Hall of Famer'],['legend',45000,'Legend'],['goat',150000,'The GOAT']]],
 ['bd','Badges','Up to three show on your profile',[['hooper',500,'Hooper'],['gridiron',500,'Gridiron'],['puck',500,'Puckhead'],['slugger',500,'Slugger'],['futbol',500,'Fútbol'],['octagon',600,'Fight night'],['campus',600,'Campus'],['brain',1500,'Big brain'],['clutch',2500,'Clutch'],['ice',4000,'Ice veins'],['sharp',6000,'Sharp'],['champ',15000,'Champ'],['goat',100000,'GOAT']]],
 ['th','Themes','Repaint the whole site (only you see it)',[['lime',600,'Classic lime'],['concrete',900,'Concrete'],['ice',1500,'Ice'],['vice',2500,'Vice'],['blood',3500,'Blood orange'],['midnight',5000,'Midnight'],['matrix',8000,'Matrix'],['sunset',12000,'Sunset strip'],['gold',30000,'Black and gold'],['goat',120000,'GOAT']]],
 ['fl','Post flair','A sticker on your posts',[['bolt',300,'Bolt'],['ice',300,'Ice cold'],['fire',400,'Fire'],['hundred',500,'Hundred'],['target',800,'Bullseye'],['rocket',1200,'Rocket'],['brain',1500,'Big brain'],['crown',3000,'Crown'],['gem',6000,'Gem'],['goat',50000,'GOAT']]],
 ['bn','Banners','The top of your profile',[['wall',500,'Brick wall'],['court',800,'Hardwood'],['pitch',800,'The pitch'],['rink',800,'The rink'],['diamond',800,'The diamond'],['gridiron',900,'The gridiron'],['city',2500,'Night city'],['aurora',6000,'Aurora'],['stadium',10000,'Under the lights'],['goat',80000,'GOAT']]],
 ['ce','Celebrations','What happens when you set a new best',[['confetti',400,'Confetti'],['stars',700,'Stars'],['spray',1200,'Paint splats'],['lightning',3000,'Lightning'],['fireworks',6000,'Fireworks'],['goat',60000,'GOAT parade']]]];
const TIERS=[[50000,'goat','GOAT'],[15000,'legend','Legendary'],[5000,'epic','Epic'],[1000,'rare','Rare'],[0,'common','Common']];
const tierOf=p=>TIERS.find(t=>p>=t[0]);
const ITEM={};SHOP.forEach(([c,cn,,L])=>L.forEach(([k,p,n])=>{const id=`${c}_${k}_${p}`;ITEM[id]={id,c,k,p,n,cn}}));
const price=id=>+String(id).split('_').pop();

// ------------------------------------------------------------------ Firestore values (maps and lists too)
const fv=v=>v===null||v===undefined?{nullValue:null}:Array.isArray(v)?{arrayValue:{values:v.map(fv)}}:typeof v==='object'?{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,fv(x)]))}}:fsV(v);
const un=v=>!v?null:'mapValue' in v?Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,un(x)])):'arrayValue' in v?(v.arrayValue.values||[]).map(un):'integerValue' in v?+v.integerValue:'doubleValue' in v?v.doubleValue:'stringValue' in v?v.stringValue:'booleanValue' in v?v.booleanValue:'timestampValue' in v?v.timestampValue:null;
const dj=j=>j&&j.fields?Object.assign(Object.fromEntries(Object.entries(j.fields).map(([k,v])=>[k,un(v)])),{_id:j.name.split('/').pop()}):null;
const upd=(p,o,mask,now)=>Object.assign({update:{name:fsName(p),fields:Object.fromEntries(Object.entries(o).map(([k,v])=>[k,fv(v)]))}},mask?{updateMask:{fieldPaths:mask}}:{},now&&now.length?{updateTransforms:now.map(f=>({fieldPath:f,setToServerValue:'REQUEST_TIME'}))}:{});
const KEY=()=>encodeURIComponent(FBC.apiKey);
async function getDoc(p){try{return dj(await fsFetch(`${FSB()}/${p}?key=${KEY()}`,{method:'GET'}))}catch(e){if(/NOT_FOUND|HTTP_404/.test(e.message))return null;throw e}}
async function query(parent,sq){const j=await fsFetch(`${FSB()}${parent?'/'+parent:''}:runQuery?key=${KEY()}`,{method:'POST',body:JSON.stringify({structuredQuery:sq})});return (j||[]).filter(x=>x.document).map(x=>dj(x.document))}
const top=(parent,coll,field,n=25)=>query(parent,{from:[{collectionId:coll}],orderBy:[{field:{fieldPath:field},direction:'DESCENDING'}],limit:n});

// ------------------------------------------------------------------ the wallet
const weekNow=()=>Math.floor((Date.now()+259200000)/604800000);          // weeks since 1970 starting on Mondays (UTC); same in the rules
const W={doc:null,live:null,busy:false,cache:new Map()};
const LS=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');localStorage.setItem(k,JSON.stringify(v))}catch(e){return null}};
const uid=()=>ACC.user&&ACC.user.uid;
const signedIn=()=>!!(MEMBERS()&&uid()&&PROF.me&&PROF.me.username);
async function rulesLive(){if(W.live!==null)return W.live;if(!MEMBERS()){W.live=false;return false}
 try{await query('',{from:[{collectionId:'wallets'}],limit:1});W.live=true}catch(e){W.live=/PERMISSION|403/.test(String(e.message))?false:null}return !!W.live}
async function wallet(force){
 if(!signedIn()||!(await rulesLive())){W.doc=null;return null}
 if(W.doc&&!force&&W.doc._uid===uid())return W.doc;
 let d=await getDoc('wallets/'+uid());
 if(!d){try{await fsCommit([Object.assign(upd('wallets/'+uid(),{pts:0,earned:0,wk:weekNow(),wkPts:0,last:{},items:[],eq:{},uname:PROF.me.username,game:'',buy:''},null,['updated']),{currentDocument:{exists:false}})]);d=await getDoc('wallets/'+uid())}catch(e){console.warn('wallet',e);return null}}
 d._uid=uid();d.last=d.last||{};d.items=d.items||[];d.eq=d.eq||{};if(ADMW(uid()))d.__adm=true;W.doc=d;W.cache.set(uid(),d);applyMine();paintPts();return d}
// one play's points: written with the time the server stamps (the rules check it against the game's minimum gap)
async function award(g,score,onWait){
 const def=G[g],pts=Math.max(0,Math.min(def.max,Math.round(score||0)));
 const best=LS('bfs_best')||{};const isBest=pts>(best[g]||0);if(isBest){best[g]=pts;LS('bfs_best',best)}
 const w=await wallet().catch(()=>null);
 if(!w)return {pts,saved:false,isBest,why:!signedIn()?'signin':'practice'};
 if(!pts)return {pts:0,saved:true,isBest:false};
 // back-to-back plays: the database pays a game at most once per real play's length, so wait out the rest of it
 const last=w.last[g]&&new Date(w.last[g]).getTime(),wait=last?def.gap*1000-(Date.now()-last)+2500:0;
 if(wait>0){if(wait>120000)return {pts,saved:false,isBest,why:'fast'};if(onWait)onWait(Math.ceil(wait/1000));await new Promise(r=>setTimeout(r,wait))}
 const go=async w=>{const wk=weekNow(),wkPts=(w.wk===wk?w.wkPts||0:0)+pts,un=PROF.me.username;
  const writes=[upd('wallets/'+uid(),{pts:(w.pts||0)+pts,earned:(w.earned||0)+pts,wk,wkPts,game:g,uname:un},['pts','earned','wk','wkPts','game','uname'],['last.'+g,'updated']),
   upd(`weeks/${wk}/pts/${uid()}`,{pts:wkPts,uname:un},null,null)];
  const pb=W.best&&W.best[g];if(pts>(pb||0))writes.push(upd(`best/${g}/s/${uid()}`,{score:pts,uname:un},null,['at']));
  await fsCommit(writes);W.best=Object.assign(W.best||{},{[g]:Math.max(pts,pb||0)})};
 try{await go(w)}catch(e){try{await go(await wallet(true))}catch(e2){console.warn('award',e2);return {pts,saved:false,isBest,why:def.np?'practice':'error'}}}   // a new game the published database rules don't list yet: a practice play
 await wallet(true);return {pts,saved:true,isBest}}
async function myBests(){if(!signedIn()||!W.live)return;if(W.best)return;W.best={};
 await Promise.all(Object.keys(G).filter(g=>G[g].max).map(async g=>{const d=await getDoc(`best/${g}/s/${uid()}`).catch(()=>null);if(d)W.best[g]=d.score}))}
async function equip(slot,id){const w=await wallet(true);if(!w)return;const eq=Object.assign({},w.eq);
 if(slot==='bd'){const cur=(eq.bd||'').split(',').filter(Boolean);const i=cur.indexOf(id);if(i>=0)cur.splice(i,1);else{cur.push(id);while(cur.length>3)cur.shift()}if(cur.length)eq.bd=cur.join(',');else delete eq.bd}
 else if(eq[slot]===id)delete eq[slot];else eq[slot]=id;
 await fsCommit([upd('wallets/'+uid(),{eq},['eq'],['updated'])]);
 if(slot==='av'){}
 return wallet(true)}
async function wearAvatar(id){await fsCommit([wUp('profiles/'+uid(),{av:id},{mask:['av']})]);PROF.me=Object.assign({},PROF.me,{av:id});PROF.cache.set(uid(),PROF.me)}
// someone else's wallet (public), for their frame, name effect, title and flair
async function walletOf(u){if(!u||!W.live)return null;if(W.cache.has(u))return W.cache.get(u);const p=getDoc('wallets/'+u).catch(()=>null);W.cache.set(u,p);const d=await p;if(d&&ADMW(u))d.__adm=true;W.cache.set(u,d);return d}
// the site owner's account (accounts.json "admins") owns every item: the database rules let it equip anything without buying
const ADMW=u=>typeof ADMINS!=='undefined'&&ADMINS.has(String(u||''));

// ------------------------------------------------------------------ avatars, frames and the rest, drawn (no images)
const AVS={spraycan:['#ff4fd8','#22d3ee','<rect x="24" y="22" width="16" height="28" rx="4" fill="#fff"/><rect x="27" y="15" width="10" height="8" rx="2" fill="#fff" opacity=".85"/><circle class="pz1" cx="44" cy="16" r="2.5" fill="#fff"/><circle class="pz2" cx="49" cy="12" r="1.8" fill="#fff"/><circle class="pz3" cx="47" cy="20" r="1.5" fill="#fff"/><path d="M24 33h16" stroke="#ff4fd8" stroke-width="3"/>'],
 boombox:['#7c3aed','#22d3ee','<rect x="13" y="23" width="38" height="22" rx="4" fill="#fff"/><circle class="pbeat" cx="23" cy="35" r="6" fill="#7c3aed"/><circle class="pbeat" cx="41" cy="35" r="6" fill="#7c3aed"/><path d="M22 23v-5h20v5" stroke="#fff" stroke-width="3" fill="none"/>'],
 sneaker:['#0ea5e9','#ff4fd8','<path d="M12 42c0-6 2-12 6-14l8 4c4 2 10 1 14 4l10 4c2 1 3 3 3 6H12z" fill="#fff"/><path d="M12 44h41" stroke="#ff4fd8" stroke-width="4"/><path d="M28 34l3-3M33 36l3-3" stroke="#0ea5e9" stroke-width="2"/>'],
 flame:['#f97316','#ff4fd8','<path class="pflk" d="M32 12c2 8 12 12 12 24a12 12 0 0 1-24 0c0-6 3-9 6-12 0 5 2 7 4 7-2-6 0-13 2-19z" fill="#fff"/>'],
 bolt:['#facc15','#22d3ee','<path class="pflk" d="M35 10L17 36h12l-3 18 19-28H33z" fill="#fff"/>'],
 rocket:['#22d3ee','#7c3aed','<g class="prise"><path d="M32 12c7 6 9 15 7 26H25c-2-11 0-20 7-26z" fill="#fff"/><circle cx="32" cy="26" r="3.5" fill="#22d3ee"/><path d="M27 40l5 8 5-8z" fill="#ff4fd8"/></g>'],
 crown:['#eab308','#ff4fd8','<path class="pbob" d="M15 42l3-20 9 9 5-13 5 13 9-9 3 20z" fill="#fff"/><rect x="15" y="44" width="34" height="5" rx="1.5" fill="#fff"/>'],
 wings:['#e2e8f0','#22d3ee','<g class="pflap"><path d="M31 30C22 18 12 20 8 24c6 0 10 3 12 6-5-1-9 1-11 4 6-1 10 0 13 3z" fill="#fff"/><path d="M33 30c9-12 19-10 23-6-6 0-10 3-12 6 5-1 9 1 11 4-6-1-10 0-13 3z" fill="#fff"/></g><circle cx="32" cy="34" r="5" fill="#fff"/>'],
 diamond:['#22d3ee','#ff4fd8','<path class="pshine" d="M20 22h24l8 10-20 20-20-20z" fill="#fff"/><path d="M20 22l12 30 12-30M12 32h40" stroke="#22d3ee" stroke-width="1.8" fill="none"/>'],
 goat:['#ff4fd8','#facc15','<path d="M22 20c-3-6-8-7-11-6 4 1 6 4 6 8M42 20c3-6 8-7 11-6-4 1-6 4-6 8" stroke="#fff" stroke-width="3" fill="none"/><path d="M20 22h24l-3 16-9 10-9-10z" fill="#fff"/><path d="M28 48l4 6 4-6" fill="#fff"/><circle cx="27" cy="31" r="2" fill="#ff4fd8"/><circle cx="37" cy="31" r="2" fill="#ff4fd8"/><text x="32" y="16" text-anchor="middle" font-size="9" font-weight="900" fill="#fff" class="pbob">G.O.A.T.</text>']};
Object.assign(AVS,{ hoop:['#f97316','#7c3aed','<rect x="16" y="12" width="32" height="20" rx="2" fill="#fff" opacity=".9"/><rect x="26" y="18" width="12" height="9" fill="none" stroke="#f97316" stroke-width="2"/><path d="M24 32h16" stroke="#ff4fd8" stroke-width="3"/><path d="M26 33l2 9h8l2-9M30 33v9M34 33v9" stroke="#fff" stroke-width="1.5" fill="none"/><circle class="prise" cx="32" cy="50" r="6" fill="#fff"/>'],
 puck:['#0ea5e9','#e2e8f0','<path d="M18 12l14 30h16" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/><ellipse class="pz1" cx="44" cy="50" rx="7" ry="3" fill="#0b1120"/>'],
 cap:['#ef4444','#1d4ed8','<path d="M16 38c0-12 7-20 16-20s16 8 16 20z" fill="#fff"/><path d="M14 38h40c0 3-3 5-8 5H14z" fill="#fff" opacity=".85"/><path d="M32 18v20" stroke="#ef4444" stroke-width="1.5"/><circle cx="32" cy="18" r="2" fill="#ef4444"/>'],
 headphones:['#7c3aed','#ff4fd8','<path d="M16 38v-6a16 16 0 0 1 32 0v6" stroke="#fff" stroke-width="4" fill="none"/><rect class="pbeat" x="12" y="34" width="9" height="14" rx="3" fill="#fff"/><rect class="pbeat" x="43" y="34" width="9" height="14" rx="3" fill="#fff"/>'],
 shades:['#facc15','#f97316','<circle cx="32" cy="34" r="16" fill="#fff"/><path d="M17 30h30v3c0 4-3 6-7 6s-6-2-7-5h-2c-1 3-3 5-7 5s-7-2-7-6z" fill="#0b1120"/><path class="pshine" d="M21 31l4 0M38 31l4 0" stroke="#fff" stroke-width="1.5"/><path d="M26 43c3 2 9 2 12 0" stroke="#0b1120" stroke-width="2" fill="none"/>'],
 trophy:['#eab308','#7c3aed','<g class="pbob"><path d="M22 14h20v10a10 10 0 0 1-20 0z" fill="#fff"/><path d="M22 17h-6c0 6 3 9 7 9M42 17h6c0 6-3 9-7 9" stroke="#fff" stroke-width="2.5" fill="none"/><rect x="29" y="34" width="6" height="7" fill="#fff"/><rect x="23" y="41" width="18" height="6" rx="1.5" fill="#fff"/></g><path class="pshine" d="M26 16v8" stroke="#eab308" stroke-width="2"/>'],
 comet:['#1e1b4b','#22d3ee','<path class="pshine" d="M10 54L36 28" stroke="#22d3ee" stroke-width="7" stroke-linecap="round" opacity=".55"/><path d="M14 52L36 30" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/><circle class="pbob" cx="40" cy="24" r="9" fill="#fff"/>'],
 phoenix:['#f97316','#ff4fd8','<g class="pflap"><path d="M32 36C24 24 12 22 6 26c8 1 12 5 14 9-6-1-10 1-12 5 7-2 12-1 16 2z" fill="#fff"/><path d="M32 36c8-12 20-14 26-10-8 1-12 5-14 9 6-1 10 1 12 5-7-2-12-1-16 2z" fill="#fff"/></g><path class="pflk" d="M32 30c3 3 4 7 0 16-4-9-3-13 0-16z" fill="#facc15"/><circle cx="32" cy="26" r="4" fill="#fff"/>'],
});
function avShop(id,size){const k=String(id).split('_')[1],a=AVS[k];if(!a)return null;
 return `<svg class="uav uavx" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="sg${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a[0]}"/><stop offset="1" stop-color="${a[1]}"/></linearGradient></defs><circle cx="32" cy="32" r="32" fill="url(#sg${k})"/><path d="M6 46c8-3 14 2 22-1s14-5 30 1v6H6z" fill="#000" opacity=".18"/>${a[2]}</svg>`}
// the page's avatar function learns the shop avatars
window.BFSAVX=avShop;
const FLAIR={bolt:'⚡',ice:'🧊',fire:'🔥',hundred:'💯',target:'🎯',rocket:'🚀',brain:'🧠',crown:'👑',gem:'💎',goat:'🐐'};
const BADGE={hooper:['🏀','Hooper'],gridiron:['🏈','Gridiron'],puck:['🏒','Puckhead'],slugger:['⚾','Slugger'],futbol:['⚽','Fútbol'],octagon:['🥊','Fight night'],campus:['🎓','Campus'],brain:['🧠','Big brain'],clutch:['⏱️','Clutch'],ice:['🧊','Ice veins'],sharp:['🎯','Sharp'],champ:['🏆','Champ'],goat:['🐐','GOAT']};
const kOf=id=>String(id||'').split('_')[1]||'';
// ------------------------------------------------------------------ Moments: collectible cards of the greatest moments in sports (they fill the trophy case on your profile)
// [key, price, title, sport emoji, date, the story in a sentence]
const MOMENTS=[
 ['robinson',2500,'Jackie Robinson debuts','⚾','April 15, 1947','Jackie Robinson plays first base for the Brooklyn Dodgers and breaks Major League Baseball\'s color line.'],
 ['wilt100',3000,'Wilt scores 100','🏀','March 2, 1962','Wilt Chamberlain scores 100 points for the Philadelphia Warriors against the Knicks in Hershey, Pennsylvania, still the NBA record.'],
 ['guarantee',3000,'Namath\'s guarantee','🏈','January 12, 1969','Joe Namath guarantees a win, and the AFL\'s Jets beat the NFL\'s Colts 16-7 in Super Bowl III.'],
 ['orr',3000,'Bobby Orr flies','🏒','May 10, 1970','Bobby Orr scores in overtime against St. Louis and flies through the air as the Bruins win the Stanley Cup.'],
 ['immaculate',3500,'The Immaculate Reception','🏈','December 23, 1972','Franco Harris scoops a deflected pass off his shoelaces and scores: Steelers 13, Raiders 7 in the playoffs.'],
 ['hank715',3500,'Hank Aaron\'s 715th','⚾','April 8, 1974','Hank Aaron homers off Al Downing for No. 715 and passes Babe Ruth as baseball\'s home run king.'],
 ['rumble',4000,'The Rumble in the Jungle','🥊','October 30, 1974','Muhammad Ali leans on the ropes, lets George Foreman punch himself out, and knocks him out in the eighth round in Kinshasa.'],
 ['miracle',5000,'The Miracle on Ice','🏒','February 22, 1980','A team of American college players beats the Soviet Union 4-3 at the Lake Placid Olympics.'],
 ['thecatch',4000,'The Catch','🏈','January 10, 1982','Joe Montana throws, Dwight Clark leaps in the back of the end zone, and the 49ers beat Dallas 28-27 to reach the Super Bowl.'],
 ['great92',4000,'Gretzky\'s 92','🏒','1981-82 season','Wayne Gretzky scores 92 goals in one season, an NHL record nobody has come close to since.'],
 ['flutie',3000,'Flutie\'s Hail Mary','🏈','November 23, 1984','Doug Flutie\'s last-second heave finds Gerard Phelan: Boston College 47, Miami 45.'],
 ['handofgod',5000,'The Hand of God and the Goal of the Century','⚽','June 22, 1986','Diego Maradona scores twice in four minutes against England at the World Cup: one with his hand, one past five defenders.'],
 ['gibson',4000,'Gibson\'s home run','⚾','October 15, 1988','A hobbling Kirk Gibson pinch-hits and homers off Dennis Eckersley to win Game 1 of the World Series for the Dodgers.'],
 ['theshot',5000,'The Shot','🏀','May 7, 1989','Michael Jordan hangs in the air over Craig Ehlo and hits at the buzzer: Bulls 101, Cavaliers 100.'],
 ['douglas',4000,'Douglas shocks Tyson','🥊','February 11, 1990','Buster Douglas, a 42-to-1 underdog, knocks out the unbeaten Mike Tyson in the tenth round in Tokyo.'],
 ['laettner',4000,'Laettner\'s shot','🏀','March 28, 1992','Grant Hill throws the length of the floor, Christian Laettner turns and scores: Duke 104, Kentucky 103 in overtime.'],
 ['leslie',3000,'The first WNBA dunk','🏀','July 30, 2002','Lisa Leslie of the Los Angeles Sparks dunks on a breakaway against the Miami Sol, the first dunk in WNBA history.'],
 ['reverse',5000,'The Reverse of the Curse','⚾','October 2004','Down 3-0 to the Yankees, the Red Sox win four straight, the first team in baseball history to come back from 0-3, and go on to win the World Series.'],
 ['kobe81',4000,'Kobe\'s 81','🏀','January 22, 2006','Kobe Bryant scores 81 points against the Toronto Raptors, the second-most in NBA history.'],
 ['helmet',5000,'The Helmet Catch','🏈','February 3, 2008','David Tyree pins Eli Manning\'s pass to his helmet, and the Giants end the Patriots\' perfect season in Super Bowl XLII.'],
 ['aguero',6000,'Agüerooooo','⚽','May 13, 2012','At 93:20 Sergio Agüero scores to beat QPR 3-2 and win Manchester City the Premier League on goal difference.'],
 ['rayallen',6000,'Ray Allen\'s corner three','🏀','June 18, 2013','Down three with seconds left in Game 6 of the Finals, Ray Allen backpedals to the corner and ties it; the Heat go on to win the title.'],
 ['kicksix',6000,'The Kick Six','🏈','November 30, 2013','Alabama tries a 57-yard field goal on the last play; Chris Davis catches it short and runs it back 109 yards: Auburn 34, Alabama 28.'],
 ['butler',6000,'Butler\'s goal-line pick','🏈','February 1, 2015','Malcolm Butler jumps the route at the 1-yard line and seals the Patriots\' win in Super Bowl XLIX.'],
 ['holm',6000,'Holm\'s head kick','🥊','November 2015','Holly Holm knocks out the unbeaten Ronda Rousey with a head kick in the second round at UFC 193 in Melbourne.'],
 ['theblock',10000,'The Block','🏀','June 19, 2016','LeBron James chases down Andre Iguodala in Game 7 of the Finals; the Cavaliers finish the comeback from 3-1 down.'],
 ['283',10000,'28-3','🏈','February 5, 2017','Down 28-3 in Super Bowl LI, the Patriots score 31 straight points and beat Atlanta 34-28 in the first Super Bowl overtime.'],
 ['messi22',25000,'Messi\'s World Cup','⚽','December 18, 2022','Argentina and France draw 3-3 in maybe the greatest final ever; Argentina win on penalties and Lionel Messi finally lifts the World Cup.']];
const MOI={};MOMENTS.forEach(m=>{MOI[m[0]]=m});
SHOP.push(['mo','Moments','Collect the greatest moments in sports. Each card tells its story; owned cards fill the trophy case on your profile, and you can wear up to three as badges.',MOMENTS.map(m=>[m[0],m[1],m[2]])]);
SHOP.forEach(([c,cn,,L])=>{if(c==='mo')L.forEach(([k,p,n])=>{const id=`${c}_${k}_${p}`;ITEM[id]={id,c,k,p,n,cn}})});
// team pennants: rep your team, for every NFL, NBA, NHL and MLB team (worn in a badge slot)
const TPL=['nfl','nba','nhl','mlb'],TPN={nfl:'NFL',nba:'NBA',nhl:'NHL',mlb:'MLB'};let TPD=null;
async function teamItems(){if(TPD)return TPD;TPD=(async()=>{const out=[];const Ds=await Promise.all(TPL.map(s=>B.data(s).catch(()=>null)));
 Ds.forEach((D,i)=>{const s=TPL[i];Object.entries((D&&D.teams)||{}).sort((a,b)=>String(a[1].n).localeCompare(String(b[1].n))).forEach(([tid,t])=>{const k=(s+String(t.ab||tid)).toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,16);
  const id=`tp_${k}_1000`;ITEM[id]={id,c:'tp',k,p:1000,n:t.n,cn:'Team pennants',sp:s,ab:t.ab,col:t.c,col2:t.c2,tid};out.push(id)})});return out})();return TPD}
const pennant=it=>`<span class="pnx" style="--p1:#${E(it.col||'334155')};--p2:#${E(it.col2||'94a3b8')}"><b>${E(it.ab||'')}</b><small>${E(TPN[it.sp]||'')}</small></span>`;
// a worn badge, whatever kind it is
function badgeHtml(id){const it=ITEM[id];if(!it)return '';if(it.c==='bd'){const b=BADGE[it.k];return b?`<span class="bdx" title="${E(b[1])}">${b[0]} ${E(b[1])}</span>`:''}
 if(it.c==='tp')return `<span class="bdx bdtp" title="${E(it.n)}">${pennant(it)}</span>`;if(it.c==='mo'){const m=MOI[it.k];return m?`<span class="bdx bdmo" title="${E(m[2])} · ${E(m[4])}">${m[3]} ${E(m[2])}</span>`:''}return ''}
function momentCard(id,small){const it=ITEM[id],m=it&&MOI[it.k];if(!m)return '';return `<div class="mocard${small?' sm':''} t-${tierOf(m[1])[1]}"><span class="moyr">${E(m[4])}</span><span class="moic">${m[3]}</span><b>${E(m[2])}</b>${small?'':`<p>${E(m[5])}</p>`}</div>`}
// achievements: earned by playing
const ACH=[['first','First points','Earn your first points',w=>(w.earned||0)>0],['k1','1,000 club','Earn 1,000 points',w=>(w.earned||0)>=1000],['k10','10K club','Earn 10,000 points',w=>(w.earned||0)>=1e4],
 ['k50','50K club','Earn 50,000 points',w=>(w.earned||0)>=5e4],['k100','Six figures','Earn 100,000 points',w=>(w.earned||0)>=1e5],
 ['g5','Tried a few','Score in five different games',w=>Object.keys(w.last||{}).length>=5],['g10','All-rounder','Score in ten different games',w=>Object.keys(w.last||{}).length>=10],
 ['gall','Played everything','Score in every game BFS has',w=>Object.entries(G).every(([k,g])=>!g.max||(w.last||{})[k])]];
function achHtml(w,mine){if(!w)return '';const got=ACH.filter(a=>a[3](w));
 return `<div class="achs">${ACH.map(a=>{const ok=got.includes(a);return (ok||mine)?`<span class="ach${ok?' on':''}" title="${E(a[2])}"><i>${ok?'🏅':'🔒'}</i><b>${E(a[1])}</b><small>${E(a[2])}</small></span>`:''}).join('')}</div><p class="bmut">${got.length} of ${ACH.length} achievements, all earned by playing.</p>`}
// trophy case for a member's profile (Community), from their public wallet
async function trophyHtml(u,mine){const w=await walletOf(u);if(!w)return '';await teamItems();const items=w.items||[];const mo=items.filter(i=>i.startsWith('mo_')&&ITEM[i]),bd=String((w.eq||{}).bd||'').split(',').filter(i=>i&&ITEM[i]&&(items.includes(i)||w.__adm));
 return `${bd.length?`<div class="tpbd">${bd.map(badgeHtml).join('')}</div>`:''}<details class="panel tcase"${mine?' open':''}><summary><b>Trophy case</b> <small class="bmut">${mo.length?`${mo.length} moment${mo.length===1?'':'s'} · `:''}${ACH.filter(a=>a[3](w)).length} achievements</small></summary>
  ${mo.length?`<div class="mogrid">${mo.map(i=>momentCard(i,true)).join('')}</div>`:''}${achHtml(w,mine)}</details>`}

// how someone's name, avatar and extras look with what they have equipped (only items they own)
function cos(w){const eq=(w&&w.eq)||{},own=new Set((w&&w.items)||[]);const ok=id=>id&&ITEM[id]&&(own.has(id)||!!(w&&w.__adm));
 return {fr:ok(eq.fr)?kOf(eq.fr):'',ne:ok(eq.ne)?kOf(eq.ne):'',tt:ok(eq.tt)?ITEM[eq.tt].n:'',fl:ok(eq.fl)?FLAIR[kOf(eq.fl)]||'':'',bn:ok(eq.bn)?kOf(eq.bn):'',ce:ok(eq.ce)?kOf(eq.ce):'',
  th:ok(eq.th)?kOf(eq.th):'',bd:(eq.bd||'').split(',').filter(ok).map(kOf)}}
function nameHtml(name,c){return `<span class="nmx${c.ne?' ne-'+c.ne:''}" data-t="${E(name)}">${E(name)}</span>${c.tt?` <span class="ttx">${E(c.tt)}</span>`:''}`}
function framed(html,c){return c.fr?`<span class="frx fr-${c.fr}">${html}</span>`:html}
// my theme and frame on my own screen
function applyMine(){const c=cos(W.doc);document.documentElement.dataset.bfsth=c.th||'';document.body.dataset.myfr=c.fr||''}
function paintPts(){const el=$('ptsbadge');const w=W.doc;if(el){el.hidden=!w;if(w)el.innerHTML=`<b>${(w.earned||0).toLocaleString()}</b><small>pts</small>`}}

// ------------------------------------------------------------------ Community: frames, name effects, titles and flair on posts
function decorate(root){if(!W.live)return;(root||document).querySelectorAll('.cmpost[data-uid]:not([data-cx])').forEach(async el=>{el.dataset.cx='1';const w=await walletOf(el.dataset.uid);if(!w)return;const c=cos(w);
 const un=el.querySelector('.cmun b');if(un&&(c.ne||c.tt)){un.outerHTML=`<b>${nameHtml(un.textContent,c)}</b>`}
 const av=el.querySelector('header a:first-child');if(av&&c.fr&&!av.querySelector('.frx'))av.innerHTML=framed(av.innerHTML,c);
 if(c.fl){const h=el.querySelector('header');if(h&&!h.querySelector('.flx'))h.insertAdjacentHTML('beforeend',`<span class="flx" title="Post flair">${c.fl}</span>`)}
 const bids=String((w.eq||{}).bd||'').split(',').filter(i=>i&&(w.items||[]).includes(i)||w.__adm&&i);if(bids.length){if(bids.some(i=>i.startsWith('tp_')))await teamItems();const nm=el.querySelector('.cmun');if(nm&&!el.querySelector('.pbds'))nm.insertAdjacentHTML('afterend',`<span class="pbds">${bids.map(badgeHtml).join('')}</span>`)}})}
if(typeof cmPost==='function'){const c0=cmPost;window.cmPost=cmPost=function(x,o){const h=c0(x,o);return x&&x.uid?h.replace('<article class="cmpost"',`<article class="cmpost" data-uid="${E(x.uid)}"`):h}}
new MutationObserver(m=>{if(m.some(r=>r.addedNodes.length))decorate()}).observe(document.body,{childList:true,subtree:true});

// ------------------------------------------------------------------ the Play hub pages
const COVER={bb:'baseball',ft:'hoops',pk:'penalty',hr:'derby',dr:'football',fg:'fieldgoal',so:'shootout',bx:'boxing'};      // real frames of the 3D games (tests/covers.py takes them)
// the other games' cards: a drawing of the game and a color of its own
const PART={fd:['#f97316','<ellipse cx="12" cy="15" rx="6" ry="1.8"/><path d="M6.4 15.6l1.6 5M17.6 15.6l-1.6 5M9.6 16.6l.8 4M14.4 16.6l-.8 4"/><circle cx="12" cy="6.5" r="3.6"/><path d="M8.4 6.5h7.2M12 2.9v7.2M3.4 7.5c1.6-1 2.8-1 4 0M20.6 7.5c-1.6-1-2.8-1-4 0"/>'],
 hl:['#22c55e','<path d="M7 20V5M3.4 8.6L7 5l3.6 3.6M17 4v15M13.4 15.4L17 19l3.6-3.6"/>'],gp:['#3b82f6','<circle cx="12" cy="8" r="3.8"/><path d="M4.6 20.5c.9-4.3 3.8-6.4 7.4-6.4s6.5 2.1 7.4 6.4"/><path d="M10.9 7a1.2 1.2 0 1 1 1.5 1.2c-.3.1-.4.3-.4.7M12 10.4v.1"/>'],
 tr:['#eab308','<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>'],gr:['#ec4899','<path d="M4 4h16v16H4zM9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16"/><path d="M5.6 6.6l.9.9 1.6-1.8M10.9 12l.9.9 1.6-1.8"/>'],pick:['#14b8a6','<path d="M7 4h10v4a5 5 0 0 1-10 0zM7 5.5H4c0 3 1.2 4.5 3.4 4.8M17 5.5h3c0 3-1.2 4.5-3.4 4.8M12 13v4M8.5 20.5c0-2.2 1.5-3.5 3.5-3.5s3.5 1.3 3.5 3.5z"/>']};
const ptsLine=(w,here)=>w?`<div class="pwal"><div><small>Your points</small><b>${(w.earned||0).toLocaleString()}</b></div><div><small>This week</small><b>${(w.wk===weekNow()?w.wkPts||0:0).toLocaleString()}</b></div>${here?'<a class="btn" href="#s/play/lboard">Leaderboards</a>':'<a class="btn" href="#s/play/me">My Player</a>'}</div>`:'';
function gate(){if(!MEMBERS())return '<div class="pnote">Points need BFS accounts, which are not set up on this copy of the site. Every game still plays.</div>';
 if(!signedIn())return `<div class="pnote pn1"><span><b>Sign in to earn points.</b> Every game plays without an account; with one, each play adds to your points, your best scores go on the leaderboards, and your players and seasons follow you to any device.</span><button class="btn" type="button" onclick="openAcc()">Sign in or join</button></div>`;
 if(W.live===false)return '<div class="pnote"><b>Practice mode for now.</b> The points system is being switched on; until then your scores show but no points are saved.</div>';return ''}
B.render.games=async()=>{await wallet().catch(()=>null);await myBests().catch(()=>{});const best=Object.assign({},LS('bfs_best')||{},W.best||{});
 return `${gate()}<a class="onban" href="#s/play/online"><span><b>Play somebody real</b><small>Challenge a friend, share a code, or take a Quick Match against any member. Eight games, one online rating.</small></span><i>Play online</i></a>${ptsLine(W.doc)}${KINDS.map(([k,n,sub])=>`<section class="psec"><div class="bsech"><h3>${E(n)}</h3><span class="bmut">${E(sub)}</span></div><div class="plgrid">${Object.entries(G).filter(([,g])=>g.k===k).map(([id,g])=>`<button class="plcard pc-${id}" type="button" data-play="${id}">${COVER[id]?`<span class="pcart"><img src="img/games/${COVER[id]}.webp" alt="" loading="lazy" width="640" height="360"><span class="pci">${SPI(g.sp)}</span></span>`:`<span class="pcart no" style="--sp:${(PART[id]||['#a855f7'])[0]}"><svg class="big" viewBox="0 0 24 24" aria-hidden="true">${(PART[id]||[])[1]||B.ICON.play}</svg></span>`}<b>${E(g.n)}</b><small>${E(g.c||g.d)}</small><span class="pcf">${g.w?`<i class="pcw">${E(g.w)}</i>`:''}${g.srv?'<i>Scored after the games</i>':g.max?`<i>${g.max} pts max</i>`:''}${g.np?'<i>New</i>':''}${best[id]?`<i>Best ${best[id]}</i>`:''}</span></button>`).join('')}</div></section>`).join('')}`};
// ------------------------------------------------------------------ My Player: one player a sport, yours to dress and to train, with every season
// he has played. The player himself lives in web3d/me.js (the games read the same thing), his record in web3d/book.js
const M3=()=>Promise.all(['me','book'].map(f=>import('./web3d/'+f+'.js')));
const jersey=(c1,c2,num,box)=>box?`<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M20 26h60v10H20z" fill="${c2}"/><path d="M20 36h60l7 44H57l-7-26-7 26H13z" fill="${c1}"/><path d="M20 36l-7 44h7l6-44zM80 36l7 44h-7l-6-44z" fill="${c2}"/></svg>`
 :`<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M34 12c4 8 28 8 32 0l22 11-8 23-11-4v46H31V42l-11 4-8-23z" fill="${c1}" stroke="${c2}" stroke-width="2.6" stroke-linejoin="round"/><path d="M34 12c4 8 28 8 32 0" fill="none" stroke="${c2}" stroke-width="5"/><text x="50" y="69" text-anchor="middle" font-size="34" font-weight="900" fill="${c2}" font-family="Barlow Condensed,Inter,sans-serif">${num}</text></svg>`;
B.render.me=async()=>{let w,ME,BK;try{[w,[ME,BK]]=await Promise.all([wallet().catch(()=>null),M3()])}catch(e){return '<div class="pnote">Your player did not load. Check your connection and try again.</div>'}
 const S=ME.SPORTS,sp=S[st.mesp]?st.mesp:S[LS('bfs_mesp')]?LS('bfs_mesp'):'basketball',X=S[sp],m=ME.read(sp),c=ME.colors(sp,m),gs=sp==='baseball'?['bb',...X.games]:X.games;
 const facts=[ME.feet(m.h),ME.BUILD[m.build][0],c[2]].join(' · '),club=sp==='baseball'&&window.BFSBALL&&BFSBALL.page?BFSBALL.page():'';
 return `<div class="mypl"><div class="pills btog mpsp">${Object.entries(S).map(([k,x])=>`<button type="button" data-mesp="${k}" class="${k===sp?'on':''}">${E(x.n)}</button>`).join('')}</div>
 <section class="mphero" style="--c1:${c[0]};--c2:${c[1]}"><div class="mpj">${jersey(c[0],c[1],m.num,sp==='boxing')}</div><div class="mpwho"><small>${E(X.role)}</small><h2>${E(m.n||'Your '+X.role.toLowerCase())}</h2><p>${E(facts)}</p><div class="mpbtns"><button class="btn" type="button" data-lock="${sp}">${ME.made(sp)?'Change your look':'Create your player'}</button>${gs.map(g=>`<button class="ghost" type="button" data-play="${g}">Play ${E(G[g].n)}</button>`).join('')}</div></div></section>
 <div class="mp2"><section class="panel mpup"><h3>Upgrades</h3>${BK.skills(sp)}</section><section class="panel mpcar"><h3>Career</h3>${club}${BK.sheet(sp)}</section></div>
 ${gate()}${w?`<section class="psec"><div class="bsech"><h3>Your points</h3><span class="bmut">Every game pays points for how well you play. They put you on the leaderboards.</span></div>${ptsLine(w,true)}${achHtml(w,true)}</section>${await kept(w)}`:''}</div>`};
// profile frames, badges and the rest that members already own from before: still theirs to wear
async function kept(w){const has=(w.items||[]).length;if(!has&&!w.__adm)return '';await teamItems();const L=(w.__adm?Object.keys(ITEM):w.items).filter(i=>ITEM[i]),eq=w.eq||{},me=PROF.me||{};if(!L.length)return '';
 const isOn=id=>{const it=ITEM[id];return it.c==='av'?me.av===id:['bd','mo','tp'].includes(it.c)?(eq.bd||'').split(',').includes(id):eq[it.c]===id};
 const prev=id=>{const it=ITEM[id],k=it.k;switch(it.c){case 'av':return avShop(id,64);case 'fr':return framed(uAv(Object.assign({},me,{uid:uid()}),56,true),{fr:k});case 'ne':return `<span class="plnm">${nameHtml(me.username||'yourname',{ne:k})}</span>`;case 'tt':return `<span class="plnm"><span class="ttx">${E(it.n)}</span></span>`;case 'bd':return `<span class="bdx">${BADGE[k][0]} ${E(BADGE[k][1])}</span>`;case 'th':return `<span class="thsw th-${k}"><i></i><i></i><i></i></span>`;case 'fl':return `<span class="flbig">${FLAIR[k]}</span>`;case 'bn':return `<span class="bnx bn-${k}"></span>`;case 'ce':return `<button class="ghost ceprev" type="button" data-ce="${k}">Preview</button>`;case 'mo':return momentCard(id,true);case 'tp':return pennant(it)}return ''};
 return `<details class="panel mpkept"><summary><b>Profile looks you own</b> <small class="bmut">${L.length}</small></summary><p class="bmut">These show on your profile and next to your posts.</p><div class="sgrid">${L.map(id=>{const on=isOn(id);return `<div class="sitem own${on?' on':''}"><div class="sprev${ITEM[id].c==='mo'?' sprmo':''}">${prev(id)}</div><b>${E(ITEM[id].n)}</b><button class="ghost" type="button" data-eq="${id}">${on?'Take off':'Wear'}</button></div>`}).join('')}</div></details>`}
document.addEventListener('click',async e=>{const b=e.target.closest('.mypl [data-mesp],.mypl [data-lock],.mypl [data-train]');if(!b)return;const D=b.dataset;
 if(D.mesp){st.mesp=D.mesp;LS('bfs_mesp',D.mesp);B.refresh();return}
 if(D.lock){openLocker(D.lock);return}
 const [ME]=await M3(),[g,k]=D.train.split(':');if(ME.train(g,k)){toast('Upgraded.','good');B.refresh()}});
function openLocker(sport){closeGame();const o=document.createElement('div');o.id='pgame';o.className='pgame';o.innerHTML='<div class="pgbar"><b>My Player</b><span id="pghud"></span><button type="button" class="bfsx" aria-label="Close">×</button></div><div class="pgstage" id="pgstage"></div>';
 document.body.appendChild(o);document.body.classList.add('noscroll');o.querySelector('.bfsx').onclick=closeGame;AFTER=()=>{if(st.sport==='play'&&st.view==='me')B.refresh()};RUN=BFS3D('locker',$('pgstage'),closeGame,()=>{},{sport,tab:'look'})}
let AFTER=null;
// the games write their own saves. When any of them has changed, note the time and let the account copy follow (a few seconds later, or as
// the page is put away)
const GK=()=>typeof GAME_KEYS==='undefined'?[]:GAME_KEYS,gall=()=>GK().filter(k=>k!=='bfs_gsv').map(k=>{try{return localStorage.getItem(k)||''}catch(e){return ''}}).join('|');let GS0=gall();
const gsync=now=>{const s=gall();if(s===GS0)return;GS0=s;try{localStorage.setItem('bfs_gsv',String(Date.now()))}catch(e){}if(now&&typeof accPush==='function')accPush();else if(window.__accDirty)window.__accDirty('bfs_gsv')};
setInterval(gsync,12000);document.addEventListener('visibilitychange',()=>{if(document.hidden)gsync(true)});
// each board is kept for a minute, so flipping tabs is instant and costs no extra reads; a failed read says so (it never looks like an empty board)
const LB=new Map();
async function board(k,f){const h=LB.get(k);if(h&&Date.now()-h.t<60000)return h.r;const r=await Promise.race([f(),new Promise((_,x)=>setTimeout(()=>x(Error('slow')),9000))]);LB.set(k,{t:Date.now(),r});return r}
B.render.lboard=async()=>{const live=MEMBERS()&&await rulesLive();
 if(!live&&W.live===false)return '<div class="pnote">Leaderboards start when the points system is switched on.</div>';
 const tab=st.lbt||'week',g=st.lbg||'',GS=Object.entries(G).filter(([,x])=>x.max),mine=LS('bfs_best')||{};let rows=[],err=!live;
 if(live)try{rows=tab==='week'?await board('w'+weekNow(),()=>top(`weeks/${weekNow()}`,'pts','pts')):tab==='all'?await board('all',()=>top('','wallets','earned')):g?await board('g'+g,()=>top(`best/${g}`,'s','score',20))
  :await board('rec',async()=>(await Promise.all(GS.map(([k])=>top(`best/${k}`,'s','score',1).then(r=>({k,r:r[0]}))))))}catch(e){err=true}
 const val=r=>tab==='week'?r.pts:tab==='all'?r.earned:r.score,rec=tab==='game'&&!g;
 setTimeout(()=>{document.querySelectorAll('#hubbody [data-lbt]').forEach(b=>b.onclick=()=>{st.lbt=b.dataset.lbt;B.refresh()});const s=$('lbg');if(s)s.onchange=()=>{st.lbg=s.value;B.refresh()};const r=$('lbretry');if(r)r.onclick=()=>B.refresh()},0);
 if(!rec)rows=rows.filter(r=>val(r)>0);
 const me=signedIn()&&!rec?rows.findIndex(r=>r._id===uid()):-1,who=r=>`<a href="#u/${E(r.uname||'')}">${E(r.uname||'member')}</a>`;
 const body=err?'<div class="pnote">The leaderboard did not load. Check your connection. <button class="ghost" type="button" id="lbretry">Try again</button></div>'
  :rec?`<div class="tblw"><table class="lbrec"><thead><tr><th>Game</th><th>Record</th><th>Held by</th><th>Your best</th><th></th></tr></thead><tbody>${rows.map(({k,r})=>`<tr><td>${E(G[k].n)}</td><td><b>${r?r.score:'–'}</b><small> of ${G[k].max}</small></td><td>${r?who(r):'<span class="bmut">Open</span>'}</td><td>${mine[k]||'–'}</td><td><button class="ghost" type="button" data-play="${k}">Play</button></td></tr>`).join('')}</tbody></table></div>`
  :`<ol class="lbx">${rows.map((r,i)=>`<li class="${r._id===uid()?'me':''}"><i>${i+1}</i>${who(r)}<b>${(val(r)||0).toLocaleString()}</b></li>`).join('')||`<li class="bmut">No scores ${tab==='week'?'this week':'here'} yet. The top spot is open.</li>`}</ol>`;
 const need=!err&&!rec&&rows.length&&me!==0?rows[0]:null,mv=me>0?val(rows[me]):0;
 return `<div class="pills btog">${[['week','This week'],['all','All time'],['game','Game records']].map(([k,n])=>`<button class="${tab===k?'on':''}" data-lbt="${k}" type="button">${n}</button>`).join('')}</div>${tab==='game'?`<select id="lbg" class="lbsel" aria-label="Game"><option value="">Every game</option>${GS.map(([k,x])=>`<option value="${k}"${k===g?' selected':''}>${E(x.n)}</option>`).join('')}</select>`:''}
 ${me===0?'<p class="lbyou">You are in first.</p>':me>0?`<p class="lbyou">You are <b>${ordi(me+1)}</b>, ${(val(rows[me-1])-mv).toLocaleString()} behind ${ordi(me)} and ${(val(need)-mv).toLocaleString()} behind the lead.</p>`:''}
 <div class="${rec||err?'':'lb2'}"><div>${body}</div>
 ${rec||err?'':`<aside><a class="onban lbon" href="#s/play/online"><span><b>Online ranking</b>Beat other members head to head and your rating goes up.</span><i class="btn">See it</i></a><div class="lbhow"><h4>How to climb</h4><p>Every game pays points for skill: up to ${Math.max(...GS.map(([,x])=>x.max))} a play, and only what you score counts. ${tab==='week'?'The board resets every Monday (UTC), so a new member can win any week.':tab==='all'?'This counts every point ever earned.':'Only your best single play counts here.'}${signedIn()?'':' Sign in and pick a username to put your scores on the board.'}</p><p><a class="btn" href="#s/play/games">Play a game</a></p></div></aside>`}</div>
 ${rec?'<p class="bmut bfoot">Records are the best single play by a member. Your best is saved on this device.</p>':''}`};
const ordi=n=>n+(['th','st','nd','rd'][(n%100-20)%10]||['th','st','nd','rd'][n%100]||'th');
document.addEventListener('click',async e=>{const b=e.target.closest('[data-play],[data-eq],[data-ce]');if(!b)return;
 if(b.dataset.play){const g=G[b.dataset.play];if(g.link){location.hash=g.link;return}openGame(b.dataset.play);return}
 if(b.dataset.ce){celebrate(b.dataset.ce);return}
 if(W.busy)return;W.busy=true;b.disabled=true;
 try{{const id=b.dataset.eq,it=ITEM[id];if(it.c==='av'){await wearAvatar(PROF.me.av===id?(AVP[0]||{}).id:id)}else await equip(['mo','tp'].includes(it.c)?'bd':it.c,id);applyMine()}
  B.refresh()}catch(err){toast(E(err.message||'That did not go through. Try again.'),'bad')}finally{W.busy=false;b.disabled=false}});

// ------------------------------------------------------------------ the game screen
let RUN=null,PLAY=0;
function openGame(g){const def=G[g];if(!def)return;closeGame();const my=++PLAY;
 const o=document.createElement('div');o.id='pgame';o.className='pgame';o.innerHTML=`<div class="pgbar"><b>${E(def.n)}</b><span id="pghud"></span>${/^(bb|dr|ft|pk|hr|fg|so|fd)$/.test(g)?'<button type="button" class="pgrot" aria-label="Turn the game sideways">⟲ Sideways</button>':''}<button type="button" class="bfsx" aria-label="Close game">×</button></div><div class="pgstage" id="pgstage"></div>`;
 document.body.appendChild(o);document.body.classList.add('noscroll');o.querySelector('.bfsx').onclick=closeGame;
 // sideways: turning the phone is enough; this button also fills the screen and turns it for you where the phone allows it (iPhones don't)
 const rot=o.querySelector('.pgrot');if(rot)rot.onclick=async()=>{const so=screen.orientation;try{if(document.fullscreenElement){so&&so.unlock&&so.unlock();await document.exitFullscreen();return}
   if(!o.requestFullscreen||!so||!so.lock)throw 0;await o.requestFullscreen({navigationUI:'hide'});await so.lock('landscape')}catch(e){if(document.fullscreenElement&&innerWidth>innerHeight)return;toast('Turn your phone sideways to play wide. If nothing happens, switch off rotation lock.')}};
  const done=async(score,line,keep)=>{const r0=RUN;RUN=null;if(r0&&r0.stop)setTimeout(()=>r0.stop(),0);
  if(my!==PLAY)return;result(g,null,score,line,keep);const r=await award(g,score,secs=>{const m=$('pgmsg');if(m&&my===PLAY)m.innerHTML=`<small>Saving your points in ${secs}s (one paid play per ${G[g].gap}s)…</small>`});if(my===PLAY)result(g,r,score,line,keep)};
 const fn=(window.BFSARC||{})[g.toUpperCase()]||GAMES[g];
 RUN=(fn||(()=>({})))($('pgstage'),done,t=>{const h=$('pghud');if(h)h.innerHTML=t})}
addEventListener('hashchange',()=>{if($('pgame'))closeGame()});      // going anywhere else (or Back) leaves the game
function closeGame(){try{if(document.fullscreenElement&&$('pgame')&&document.fullscreenElement===$('pgame')){screen.orientation&&screen.orientation.unlock&&screen.orientation.unlock();document.exitFullscreen()}}catch(e){}
 if(RUN&&RUN.stop)RUN.stop();RUN=null;const o=$('pgame');if(o)o.remove();if(!$('bfsov')||$('bfsov').hidden)document.body.classList.remove('noscroll');const f=AFTER;AFTER=null;if(f&&o)f()}
function result(g,r,score,line,keep){const def=G[g],el=$('pgstage');if(!el)return;
 if(r&&$('pgmsg')&&el.querySelector('.pgend')){/* the screen is up: only the points line changes */}
 const msg=!r?'<small>Saving your points…</small>':r.saved?`<b class="pgpts${r.pts?'':' zero'}">+${r.pts} point${r.pts===1?'':'s'}</b>`:r.why==='signin'?`<b class="pgpts${r.pts?'':' zero'}">${r.pts} points</b><small>Sign in and every play like this one adds to your points.</small>`:r.why==='practice'?`<b class="pgpts">${r.pts}</b><small>Practice mode: the points system is being switched on.</small>`:r.why==='fast'?`<small>Too quick since your last paid play of this game. This one did not count.</small>`:`<small>The points did not save. Check your connection and play again.</small>`;
 el.innerHTML=`<div class="pgend"><div class="pgsc">${Math.round(score)}<small>/ ${def.max}</small></div>${line?`<p>${line}</p>`:''}${r&&r.isBest?'<p class="pgnew">New personal best!</p>':''}<div id="pgmsg">${msg}</div>
 <div class="pgbtns"><button class="btn" type="button" id="pgagain">Play again</button><button class="ghost" type="button" id="pgshare">Share in Community</button><a class="ghost" href="#s/play/lboard">Leaderboards</a></div>${keep?`<div class="pgkeep">${keep}</div>`:''}</div>`;
 $('pgagain').onclick=()=>openGame(g);
 $('pgshare').onclick=()=>{closeGame();location.hash='community';setTimeout(()=>{const t=document.querySelector('#cm_form textarea');if(t){t.value=`I scored ${Math.round(score)} in ${def.n} on BFS Play. Beat that. #bfsplay`;t.focus();t.dispatchEvent(new Event('input',{bubbles:true}))}},900)};
 if(r&&r.isBest)celebrate(cos(W.doc).ce||'confetti')}
function celebrate(kind){const c=document.createElement('div');c.className='celx ce-'+kind;const n=kind==='fireworks'?5:kind==='lightning'?4:kind==='goat'?18:46;
 for(let i=0;i<n;i++){const s=document.createElement('i');s.style.left=(Math.random()*100)+'%';s.style.animationDelay=(Math.random()*.5)+'s';s.style.setProperty('--h',Math.floor(Math.random()*360));s.style.setProperty('--x',(Math.random()*2-1).toFixed(2));c.appendChild(s)}
 document.body.appendChild(c);setTimeout(()=>c.remove(),2600)}

// ---------------------------------------------------------------- the knowledge games (BFS's own data files)
// the sports a knowledge game can use: teams come from each sport's data, players from the fantasy data (NFL: the NFL tools)
const KSP=[['all','All sports'],['nfl','NFL'],['nba','NBA'],['nhl','NHL'],['mlb','MLB'],['soccer','Soccer'],['wnba','WNBA'],['college','College']];
const PLAYS=['nfl','nba','nhl','mlb'];
const tsOf1=sp=>sp==='all'?B.TEAMS:sp==='soccer'?B.SOC.filter(x=>x!=='ucl'):sp==='college'?['ncaaf','ncaam']:[sp];
const tsOf=sp=>[...new Set(String(sp).split(',').flatMap(tsOf1))];
async function pool(sp='all'){const T=tsOf(sp),SS=String(sp).split(','),PS=SS.includes('all')?PLAYS:PLAYS.filter(k=>SS.includes(k));
 const [Ds,Fs]=await Promise.all([Promise.all(T.map(s=>B.data(s))),Promise.all(PS.filter(s=>s!=='nfl').map(s=>B.data(s+'_fantasy')))]);
 const teams=[];T.forEach((s,i)=>{const D=Ds[i];if(!D||!D.order)return;const coll=B.SP[s].coll;D.order.slice(0,coll?40:99).forEach(t=>{const m=D.teams[t];if(m&&m.n)teams.push({s,id:t,n:m.n,logo:m.logo,m,D})})});
 const players=[];PS.filter(s=>s!=='nfl').forEach((s,i)=>{const F=Fs[i];if(!F)return;F.players.slice(0,200).forEach(p=>players.push(Object.assign({s},p)))});
 if(PS.includes('nfl')&&typeof P!=='undefined')P.filter(p=>p.fpg!=null&&p.g>=3&&['QB','RB','WR','TE'].includes(p.p)).sort((a,b)=>b.fpg-a.fpg).slice(0,200).forEach(p=>players.push({s:'nfl',id:p.id,n:p.n,tm:p.t,pos:p.p,fp:p.fpg,season:{GP:p.g}}));
 return {teams,players,Ds,T,sp}}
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

// ---- Higher or Lower
// ---- Guess the Player

// ---- the knowledge-game question bank: real, current numbers from BFS (leaders, award races, team ratings, advanced stats) and
// the history in Moments, in many question types, with easy, medium and hard versions (closer choices, deeper players)
const LGN={nfl:'NFL',nba:'NBA',nhl:'NHL',mlb:'MLB',wnba:'WNBA',ncaaf:'college football',ncaam:'college basketball',epl:'Premier League',laliga:'La Liga',bund:'Bundesliga',seriea:'Serie A',ligue1:'Ligue 1',mls:'MLS'};
const lsOf1=sp=>sp==='all'?['nfl','nba','nhl','mlb','wnba','ncaaf','ncaam','epl','laliga','bund','seriea','ligue1','mls']:sp==='soccer'?['epl','laliga','bund','seriea','ligue1','mls']:sp==='college'?['ncaaf','ncaam']:[sp];
const lsOf=sp=>[...new Set(String(sp).split(',').flatMap(lsOf1))];   // several sports: 'nfl,nba'
const catName=c=>String(c.n||'').replace(/^Average /,'').replace(/^3 points field goal percentage$/,'3-point percentage').replace(/Free Throws Percentage/,'free-throw percentage').toLowerCase();
const low=c=>/goals against|earned run|walks plus hits|personal fouls/i.test(c.n||'');     // categories where lower leads
const pick3=(L,a,n=3)=>shuffle(L.filter(x=>x!==a)).slice(0,n);
const uniq=a=>[...new Set(a)];
async function qbank(sp){const LS_=lsOf(sp);const [L,Ds,ADV]=await Promise.all([B.data('leaders'),Promise.all(LS_.map(s=>B.data(s).catch(()=>null))),Promise.all(['nba','nfl','nhl'].filter(s=>LS_.includes(s)).map(s=>B.data('adv_'+s).then(a=>[s,a]).catch(()=>[s,null])))]);
 const Q=[];let TY='';const add=(d,q,a,o,ex,s)=>{o=uniq(o);if(o.length<2||!o.includes(a))return;Q.push({d,q,a,o:shuffle(o),ex,s,ty:TY})};
 LS_.forEach((s,i)=>{const X=L&&L.sports&&L.sports[s],D=Ds[i],lg=LGN[s];
  // leaders: who leads, who ranks Nth, how much, who has more, which team
  (X&&X.cats||[]).filter(c=>(c.rows||[]).length>=6&&!/kickoff|punt|personal fouls|^points$|double double|total points|interception yards/i.test(c.n||'')).forEach(c=>{const R=c.rows,cn=catName(c),nm=R.map(r=>r.n),rate=/percent|average|per game|rating|per inning|era$/i.test(c.n||'');
   TY='lead';add(1,`Who leads the ${lg} in ${cn}?`,R[0].n,[R[0].n,...pick3(nm.slice(1,6))],`${R[0].n} (${R[0].tm||''}): ${R[0].dv}`,s);
   const k=2+Math.floor(Math.random()*3);TY='rank';if(R[k])add(3,`Who ranks ${qord(k+1)} in the ${lg} in ${cn}?`,R[k].n,[R[k].n,...pick3(nm.slice(0,Math.min(9,R.length)),R[k].n)],`${R[k].n}: ${R[k].dv} (${qord(k+1)})`,s);
   const j=Math.floor(Math.random()*Math.min(8,R.length)),r=R[j],vals=uniq(R.map(x=>x.dv)).filter(v=>v!==r.dv);
   TY='value';if(vals.length>=3)add(2,`${r.n} (${r.tm||''}): how much in ${cn}?`,r.dv,[r.dv,...shuffle(vals.slice(Math.max(0,j-3),j+4)).slice(0,3)],`${r.n}: ${r.dv}${', '+qord(j+1)} in the ${lg}`,s);
   const a=Math.floor(Math.random()*(R.length-1)),b=Math.min(R.length-1,a+1+Math.floor(Math.random()*2));if(R[a].dv!==R[b].dv){const hi=low(c)?(R[a].v<R[b].v?R[a]:R[b]):(R[a].v>R[b].v?R[a]:R[b]);
    TY='pair';add(b-a<=1?3:2,rate?`${low(c)?'Lower':'Higher'} ${cn}: ${R[a].n} or ${R[b].n}?`:`More ${cn}: ${R[a].n} or ${R[b].n}?`,hi.n,[R[a].n,R[b].n],`${R[a].n} ${R[a].dv} · ${R[b].n} ${R[b].dv}`,s)}
   const t=R[Math.min(R.length-1,3+Math.floor(Math.random()*Math.max(1,R.length-3)))];if(t&&t.tm&&D&&D.teams){const tn=ab=>{const m=Object.values(D.teams).find(x=>x.ab===ab);return m?m.n:ab};
    const others=shuffle(Object.values(D.teams).map(x=>x.n).filter(n=>n!==tn(t.tm))).slice(0,3);TY='team';add(2,`Which team does ${t.n} play for?`,tn(t.tm),[tn(t.tm),...others],`${t.n} plays for the ${tn(t.tm)}`,s)}});
  // award races and winners
  TY='award';(X&&X.awards||[]).forEach(w=>{const nm=String(w.n||'').replace(/ (ladder|race)$/,'');
   if((w.rows||[]).length>=5){const R=w.rows;add(2,`Who is No. 1 in BFS's ${lg} ${nm} race right now?`,R[0].n,[R[0].n,...pick3(R.slice(1,6).map(x=>x.n))],`${R[0].n} leads: ${R[0].line||''}`,s);
    if(R[2])add(3,`Who is No. 3 in BFS's ${lg} ${nm} race?`,R[2].n,[R[2].n,...pick3(R.slice(0,7).map(x=>x.n),R[2].n)],`No. 3: ${R[2].n}`,s)}
   (w.winners||[]).forEach(x=>{const pool_=(w.winners||[]).map(y=>y.w).concat(x.also||[]).map(z=>String(z).replace(/ \(.*$/,''));if(uniq(pool_).length>=3)add(2,`Who won the ${w.season||''} ${x.n}?`.replace('  ',' '),x.w,[x.w,...pick3(uniq(pool_),x.w)],`${x.w}${x.tm?' ('+x.tm+')':''}`,s)})});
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
 TY='adv';ADV.forEach(([s,A])=>{if(!A||!A.players)return;const P_=Object.values(A.players).filter(p=>p.q);const lg=LGN[s];
  const top=(k,f)=>P_.filter(p=>p.s&&p.s[k]&&(!f||f(p))).sort((a,b)=>b.s[k][0]-a.s[k][0]);
  const ask=(k,label,f,fmtv)=>{const L_=top(k,f);if(L_.length<8)return;add(3,`Who leads the ${lg} in ${label} this season (among regulars)?`,L_[0].n,[L_[0].n,...pick3(L_.slice(1,7).map(p=>p.n))],`${L_[0].n}: ${fmtv(L_[0].s[k][0])}`,s)};
  if(s==='nba'){ask('vorp','VORP (value over a replacement player)',null,v=>v.toFixed(1));ask('bpm','Box Plus/Minus',null,v=>(v>0?'+':'')+v.toFixed(1));ask('ts','true shooting %',null,v=>(100*v).toFixed(1)+'%')}
  if(s==='nfl'){ask('epa_db','EPA per dropback (QBs)',p=>p.pos==='QB',v=>v.toFixed(2));ask('wopr','WOPR (receiver opportunity)',p=>p.pos==='WR'||p.pos==='TE',v=>v.toFixed(2));ask('havoc','BFS havoc plays',p=>['DL','LB','DB'].includes(p.pos),v=>String(v))}
  if(s==='nhl'){ask('p60','points per 60 minutes',p=>p.pos==='F',v=>v.toFixed(2));ask('gsaa','goals saved above average (goalies)',p=>p.pos==='G',v=>v.toFixed(1))}});
 // history: the Moments, by year
 const SPL=String(sp).split(',');if(SPL.includes('all')||SPL.some(x=>['nfl','nba','nhl','mlb','soccer','wnba','college','mma','boxing'].includes(x))){const SPOF={'🏈':['nfl','college'],'🏀':['nba','wnba','college'],'🏒':['nhl'],'⚾':['mlb'],'⚽':['soccer'],'🥊':['mma','boxing']};
  TY='hist';MOMENTS.forEach(m=>{const y=+(String(m[4]).match(/(\d{4})$/)||[])[1];if(!y||(!SPL.includes('all')&&!(SPOF[m[3]]||[]).some(x=>SPL.includes(x))))return;
   const o=uniq([y,...shuffle([y-8,y-5,y-3,y-2,y-1,y+1,y+2,y+3,y+5,y+8]).slice(0,3)]).map(String);add(m[1]>=5000?3:2,`${m[2]}: what year? ${m[5]}`,String(y),o,`${m[2]}: ${m[4]}`,'hist')})}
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
// an online match: ten questions both players get, chosen by the match's seed. Every question has its own place in the draw, so the two
// get the same ten even if one of them has a slightly newer question file
function matchQs(Q,H,seed){const h=s=>{let x=2166136261;for(const c of s){x^=c.charCodeAt(0);x=Math.imul(x,16777619)}x^=x>>>15;x=Math.imul(x,2246822507);return (x^x>>>13)>>>0},L=(H&&H.q&&H.q.length>50?H.q.map(q=>({id:q.id,q:q.q,o:q.o,a:q.o[q.a],ex:q.x,d:q.d,ty:q.t})):Q.map(q=>({id:q.q,...q}))).filter(q=>q.o&&q.o.length>2).map(q=>[h(seed+'|'+q.id),q]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]),used=new Set(),ty={},out=[];
 for(const [d,k] of [[1,3],[2,4],[3,3]]){let n=0;for(const q of L){if(n>=k)break;if(q.d!==d||used.has(q.q)||(ty[q.ty]||0)>=2)continue;used.add(q.q);ty[q.ty]=(ty[q.ty]||0)+1;out.push(q);n++}}return out}
// ---- Trivia Blitz: 10 questions, warm-ups first, experts last, 90 seconds
function TR(el,done,hud,sp,on){let alive=true,score=0,i=0,end=0,timer=0,streak=0;
 (async()=>{const [Q,H]=await Promise.all([qbank(sp),B.data('trivia').catch(()=>null)]);const qs=on?matchQs(Q,H,on.seed):histMix(Q,H,sp);if(!alive)return;if(qs.length<5){card(el,'<p>Not enough questions for this sport right now. Try All sports.</p>');return}
  end=performance.now()+90000;
  const clock=()=>{if(!alive)return;const left=Math.max(0,Math.ceil((end-performance.now())/1000));hud(`${left}s · ${i}/${qs.length} · ${score} pts`);const b=el.querySelector('.trbar i');if(b)b.style.width=(100*left/90)+'%';if(left<=0){alive=false;done(score,`${score/10} right before the clock ran out.`);return}timer=setTimeout(clock,250)};clock();
  const ask=()=>{if(!alive)return;if(i>=qs.length){alive=false;clearTimeout(timer);done(score,`${score/10} of ${qs.length} right.`);return}const q=qs[i];
   card(el,`<div class="trbar"><i></i></div><div class="trhd"><span class="trd d${q.d}">${DL[q.d]}</span><span class="bmut">Question ${i+1} of ${qs.length}${streak>1?` · ${streak} in a row 🔥`:''}</span></div><div class="trq">${E(q.q)}</div><div class="tro">${q.o.map(o=>`<button class="ghost" type="button" data-o="${E(o)}">${E(o)}</button>`).join('')}</div><div class="trex" aria-live="polite"></div>`);
   el.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>{const ok=b.dataset.o===q.a;b.classList.add(ok?'good':'bad');if(ok){score+=10;streak++;if(on)on.live(score)}else{streak=0;const r=[...el.querySelectorAll('[data-o]')].find(x=>x.dataset.o===q.a);if(r)r.classList.add('good')}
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
   hud(`Streak ${streak} · ${Math.min(150,streak*10)} pts`);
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
  const P=D.grid,T=D.teams,day=B.etDay(),R=daySeed('grid|'+day+'|'+sp);const r=()=>R();const pk=a=>a[Math.floor(r()*a.length)];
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
     if(x)return `<div class="grc2 ok"><b>${E(x.n)}</b><small>${Math.max(1,Math.round(100*x.sh))}% · +${x.pts}</small></div>`;
     const F=fits(a,b).sort((p,q)=>q.f-p.f);return `<div class="grc2 miss"><small>Most common</small><b>${E(F[0]?F[0].n:'–')}</b><small>${F.length} answer${F.length===1?'':'s'}</small></div>`}).join('')}`).join('')}</div></div>`;
   done(Math.min(200,pts),`${got.length}/9 squares · ball knowledge ${bk}% (rarer answers score more).`,keep)};
  const paint=msg=>{if(!alive)return;const got=Object.values(st.cells),pts=got.reduce((s,c)=>s+c.pts,0);hud(`${LGN[sp]} grid · ${got.length}/9 · ${pts} pts · ${st.left} guesses left`);
   el.innerHTML=`<div class="pq grd2"><p class="bmut">${LGN[sp]} · ${E(B.niceDay(day))} · a new grid every day. Name a player who fits the row and the column. Every player since 2004 who led a leaderboard or won an award counts.</p>
    <div class="grdb"><span></span>${cols.map(c=>`<b class="grh">${lab(c)}</b>`).join('')}${rows.map((a,i)=>`<b class="grh">${lab(a)}</b>${cols.map((b,j)=>{const x=st.cells[i+'_'+j];return `<button type="button" class="grc2${x?' ok':''}${active===i+'_'+j?' on':''}" data-c="${i}_${j}"${x?' disabled':''}>${x?`<b>${E(x.n)}</b><small>${Math.max(1,Math.round(x.sh*100))}% rarity · +${x.pts}</small>`:'?'}</button>`}).join('')}`).join('')}</div>
    ${active?`<div class="gpin"><input id="grq2" placeholder="${E(rows[+active[0]].lab)} + ${E(cols[+active[2]].lab)}" autocomplete="off"><div id="grac2" class="gpac"></div></div>`:`<p class="bmut">Tap a square.</p>`}
    ${msg?`<p class="bmut">${msg}</p>`:''}<div class="pgbtns"><button class="ghost" id="grfin" type="button">${st.left<=0||got.length===9?'See score':'Finish'}</button></div></div>`;
   el.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{active=b.dataset.c;paint()});$('grfin').onclick=finish;
   const q=$('grq2');if(q){q.focus();q.oninput=()=>{const v=q.value.toLowerCase().trim();$('grac2').innerHTML=v.length<2?'':P.filter(p=>p.n.toLowerCase().includes(v)).slice(0,8).map(p=>`<button type="button" data-p="${E(p.n)}">${E(p.n)}</button>`).join('');
    $('grac2').querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{const p=P.find(x=>x.n===b.dataset.p),[i,j]=active.split('_').map(Number);st.left--;
     if(st.used.includes(p.n)){paint('Already used.');save();return}
     if(rows[i].fn(p)&&cols[j].fn(p)){const sh=share([rows[i],cols[j]],p);const pts=10+Math.round(12*(1-sh));st.cells[active]={n:p.n,sh,pts};st.used.push(p.n);active=null;save();
      if(Object.keys(st.cells).length===9||st.left<=0){paint(`${p.n} fits.`);setTimeout(finish,900)}else paint(`${p.n} fits: ${Math.max(1,Math.round(sh*100))}% rarity, +${pts}.`)}
     else{active=null;save();if(st.left<=0){paint(`${p.n} doesn't fit. Out of guesses.`);setTimeout(finish,900)}else paint(`${p.n} doesn't fit that square.`)}})}}};
  paint()})();return {stop(){alive=false}}}

// ---- Pick'em: today's games across sports, saved on this device and in your account; scored after the games
function PICK(el,done,hud){let alive=true;
 (async()=>{const day=B.etDay(),L=['nba','nhl','nfl','ncaaf','ncaam','mlb','wnba','epl','laliga','bund','seriea','ligue1','mls'];
  const boards=await Promise.all(L.map(async s=>{const [G,D]=await Promise.all([B.scoreboard(s,day).catch(()=>[]),B.data(s)]);return G.filter(g=>g.h&&g.a&&g.state==='pre').slice(0,8).map(g=>({s,g,D}))}));
  const games=boards.flat().slice(0,30);const key='bfs_picks_'+day,mine=LS(key)||{};
  const odds=x=>{if(B.isSoc(x.s)){const o=B.bfsOdds3(x.s,x.g,x.D);return o?{h:o.h,a:o.a,d:o.d}:null}const p=B.bfsOdds(x.s,x.g,x.D);return p==null?null:{h:p,a:1-p}};
  const pay=p=>p?Math.min(40,Math.round(10*.5/Math.max(p,.125))):10;
  const paint=()=>{if(!alive)return;hud(`${Object.keys(mine).length} picks today`);
   card(el,`<p class="bmut">Pick the winner of each game before it starts. A right pick pays 10 points at even odds and more for the teams BFS doubted (up to 40). Picks are scored once the games finish.${signedIn()?'':' Sign in so your picks count for points.'}</p>
   <div class="pklist">${games.map(x=>{const o=odds(x),g=x.g,k=x.s+':'+g.id,cur=mine[k];const side=(t,p,w)=>`<button type="button" class="pkb${cur===w?' on':''}" data-k="${k}" data-w="${w}"><img src="${E(t.logo||'')}" alt="" onerror="this.remove()"><b>${E(t.ab||t.n)}</b><small>${p!=null?Math.round(p*100)+'% · pays '+pay(p):''}</small></button>`;
    return `<div class="pkg"><small>${E(B.SP[x.s].s||B.SP[x.s].n)} · ${new Date(g.date).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</small><div class="pkrow">${side(g.a,o&&o.a,'a')}${o&&o.d!=null?`<button type="button" class="pkb pkd${cur==='d'?' on':''}" data-k="${k}" data-w="d"><b>Draw</b><small>${Math.round(o.d*100)}% · pays ${pay(o.d)}</small></button>`:''}${side(g.h,o&&o.h,'h')}</div></div>`}).join('')||'<p>No games left to pick today. Come back tomorrow.</p>'}</div>
   <div class="pgbtns"><button class="btn" id="pkdone" type="button">Save picks</button></div>`);
   el.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{mine[b.dataset.k]=b.dataset.w;LS(key,mine);paint()});
   $('pkdone').onclick=async()=>{await savePicks(day,mine,games,odds).catch(()=>{});closeGame();toast(`Saved ${Object.keys(mine).length} picks. They are scored when the games finish.`,'good')}};
  paint()})();return {stop(){alive=false}}}
async function savePicks(day,mine,games,odds){if(!signedIn()||!(await rulesLive()))return;const W2=[];
 for(const [k,w] of Object.entries(mine)){const x=games.find(y=>y.s+':'+y.g.id===k);if(!x)continue;const o=odds(x);W2.push(upd(`picks/${uid()}/p/${k.replace(':','_')}`,{s:x.s,g:String(x.g.id),w,p:o?(w==='h'?o.h:w==='a'?o.a:o.d):null,day},null,['at']))}
 if(W2.length)await fsCommit(W2)}
const GAMES={hl:withSport(HL),gp:oneLeague(GPW,'Guess the Player: pick a league'),tr:withSport(TR),gr:oneLeague(GRD,'Daily Grid: pick a league'),pick:PICK};

// ------------------------------------------------------------------ the header points badge and sign-in refresh
function badge(){const acc=$('accbtn');if(!acc||$('ptsbadge'))return;const a=document.createElement('a');a.id='ptsbadge';a.className='ptsb';a.href='#s/play/games';a.hidden=true;a.title='Your BFS points';acc.before(a)}
badge();let lastU=null;setInterval(()=>{const u=signedIn()?uid():null;if(u!==lastU){lastU=u;W.doc=null;W.best=null;if(u)wallet().catch(()=>{});else{paintPts();applyMine()}}},1500);
window.BFSPLAY={upd,un,trivia:(el,done,hud,on)=>TR(el,done,hud,'all',on),celebrate:()=>celebrate(cos(W.doc).ce||'confetti'),qbank,trophyHtml,teamItems,G,ITEM,SHOP,wallet,award,cos,nameHtml,framed,walletOf,openGame,weekNow,live:()=>W.live===true};
rulesLive().catch(()=>{});
// this file loads after the first page is drawn: if that page was a Play page, draw it again now that its views exist
if(st.sport==='play'&&document.body.dataset.tab==='hub')B.refresh();
})();
