// Seasons for basketball, football, hockey and soccer: eight clubs, a schedule, a table and a playoff bracket, kept on this device. You play your
// club's games; the rest of the round is worked out from how good the clubs are. No graphics in here (tests/season_sim.mjs plays
// hundreds of seasons on it). Who plays for each club, the draft and the free agents are in club.js; the menu and the page after a game are drawn by modes.js from what hub() and after() give back.
import * as FO from './club.js';
const cl=(x,a,b)=>Math.max(a,Math.min(b,x));
const C=(ab,city,c1,c2,b,f,h,k)=>({ab,city,c1,c2,nick:{ft:b,dr:f,so:h,pk:k}});
export const CLUBS=[
 C('HBR','Harbor City','#1d4ed8','#f8fafc','Tides','Anchors','Breakers','Mariners'),C('RDG','Ridgeview','#b91c1c','#f8fafc','Peaks','Bison','Rockslide','Rovers'),
 C('LAK','Lakemont','#0f766e','#fde68a','Herons','Pikes','Loons','Wanderers'),C('IRN','Ironvale','#3f3f46','#f97316','Forge','Hammers','Anvils','Foundry'),
 C('SUN','Sunport','#ea580c','#fef3c7','Flare','Scorpions','Stingrays','Solar'),C('NTH','Northgate','#0c4a6e','#bae6fd','Frost','Blizzard','Icebergs','Polars'),
 C('RED','Redwood','#166534','#fef9c3','Stags','Timbermen','Moose','Rangers'),C('BAY','Bay Point','#6d28d9','#f5f3ff','Sails','Gulls','Foghorns','Athletic')];
export const clubName=(i,id)=>`${CLUBS[i].city} ${CLUBS[i].nick[id]}`;
// how each sport runs its season. bo: games it takes to win a series; ot: an overtime loss earns a point in the table; draw: league games
// can end level (the o column is then draws); win: points for a win
const RULES={ft:{bo:2,len:[7,14],w:'three on three, to 21'},dr:{bo:1,len:[7,14],w:'four drives each'},so:{bo:2,len:[7,14],ot:true,w:'three on three'},pk:{bo:1,len:[7,14],draw:true,win:3,w:'five a side'}};
export const seasonRules=id=>RULES[id];
const rng=s=>{let h=s>>>0;return ()=>{h=h+0x6D2B79F5|0;let t=Math.imul(h^h>>>15,1|h);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}};
const mix=(a,b)=>Math.imul((a^0x9E3779B9)+b*2654435761,1597334677)>>>0;
// everybody meets everybody (the circle method); the second time round home and away trade places
export function schedule(len,seed){const n=8,r=rng(mix(seed,11)),o=[...Array(n).keys()];for(let i=n-1;i>0;i--){const j=Math.floor(r()*(i+1));[o[i],o[j]]=[o[j],o[i]]}
 const W=[],H=Array(n).fill(0);for(let k=0;k<n-1;k++){const a=[o[0],...Array.from({length:n-1},(_,i)=>o[1+(i+k)%(n-1)])],g=[];for(let i=0;i<n/2;i++){const x=a[i],y=a[n-1-i];const f=H[x]===H[y]?(k+i)%2:H[x]<H[y];H[f?x:y]++;g.push(f?[x,y]:[y,x])}W.push(g)}
 return len>7?W.concat(W.map(g=>g.map(([x,y])=>[y,x]))):W}
const table=()=>CLUBS.map(()=>({w:0,l:0,o:0,f:0,a:0,s:''}));
export function create(id,me,{len=7,lv=2,seed=(Math.random()*1e9)|0}={}){const L={v:2,id,me,len,lv,seed,no:1,titles:0,hist:[],you:{ov:66,yr:2}};return begin(L)}
function begin(L){const r=rng(mix(L.seed,L.no)),q=[.08,.22,.36,.5,.62,.76,.92].sort(()=>r()-.5);
 // year one: seven other clubs from poor to very good. After that a club is as good as the players it has kept, drafted and signed
 if(!L.ro)FO.found(L,CLUBS.map((_,i)=>i===L.me?.42:q.pop()),mix(L.seed,77));else if(L.off)FO.ready(L);else FO.rate(L);
 L.wk=0;L.t=table();L.sch=schedule(L.len,mix(L.seed,L.no));L.po=null;L.res=[];L.st={g:0};L.done=null;return L}
/* the clubs for one game outside a season: the same men every time, and every club worth the same, so whoever you pick only the level decides
   how hard it is (fair: nobody's upgrades count) */
export function quick(id,me){const L={v:2,id,me,seed:4101,no:1,fair:1,you:{ov:66,yr:2}};FO.found(L,CLUBS.map(()=>.5),4101+id.charCodeAt(0));for(let i=0;i<8;i++){const l=FO.lineup(L,i).map(x=>x.m).filter(Boolean),d=66-l.reduce((s,m)=>s+FO.ov(id,m),0)/l.length;for(const m of L.ro[i])for(const k in m.a)m.a[k]=Math.round(cl(m.a[k]+d,30,98))}return FO.rate(L)}
export const again=L=>{L.no++;return begin(L)};
// the year is over: the awards and your line go in the book, everybody is a summer older, and the front office opens
export function wrap(L,name){if(!L.done||L.off)return null;const rec=L.t.map(t=>t.w/Math.max(1,t.w+t.l+t.o)),W=FO.leaders(L,rec,L.st,name),h=L.hist[L.hist.length-1];if(h){h.aw=W.aw;h.st={...L.st};h.club=L.me;h.ov=L.you.ov;h.len=L.len;h.lv=L.lv}
 L.lead=W.rows;FO.summer(L,standings(L));return h}
// you enter the draft: how high you go is how good you are against the other seven best prospects, and the worst club picks first
export function enter(id,o={}){const seed=o.seed??(Math.random()*1e9)|0,r=rng(mix(seed,5)),ov=o.ov||66,cls=Array.from({length:7},()=>60+r()*14),n=1+cls.filter(x=>x>ov+3).length;const c=CLUBS.map((_,i)=>i).sort((a,b)=>mix(seed,a+40)-mix(seed,b+40));const L=create(id,c[n-1],{...o,seed});L.you.ov=ov;L.pk=n;FO.rate(L);return L}
// one game between two of the other clubs: the better side wins more often, by scores its sport really has
export function sim(id,ra,rb,r,po=false){const ed=(ra-rb)*2.1+.12,pa=1/(1+Math.exp(-ed)),aw=r()<pa;let x,y,ot=false;
 if(id==='ft'){const m=r(),e=Math.abs(ra-rb);if(m<.62){x=21+(r()<.3?1:0);y=Math.round(cl(19.6-r()*r()*12-e*4,6,20))}else{x=Math.round(15+r()*5.4);y=Math.round(cl(x-1-r()*r()*8-e*3,5,x-1));if(y===x-1&&r()<.22){y=x-2;ot=true}}}
 else if(id==='dr'){const T=[0,3,6,7,10,13,14,17,20,21,24,27,28];const a=T[Math.floor(cl(3+r()*8+Math.abs(ra-rb)*2,0,12))];let b=T[Math.floor(cl(r()*7,0,12))];if(b===a)b=Math.max(0,a-(r()<.5?3:7));x=Math.max(a,b)||3;y=Math.min(a,b);if(x===y)x+=3}
 else if(id==='pk'){const P=m=>{let L_=Math.exp(-m),k=0,p=1;do{k++;p*=r()}while(p>L_);return k-1};x=P(2.5+Math.abs(ra-rb)*1.2);y=P(1.9);if(x<y)[x,y]=[y,x];if(x===y){if(!po&&r()<.62)return [x,y,false];x++;ot=!!po}}
 else{const P=m=>{let L_=Math.exp(-m),k=0,p=1;do{k++;p*=r()}while(p>L_);return k-1};x=P(3.2+Math.abs(ra-rb));y=P(2.6);if(x<y)[x,y]=[y,x];if(x===y){x++;ot=true}}
 return aw?[x,y,ot]:[y,x,ot]}
function put(L,h,a,x,y,ot){const A=L.t[h],B=L.t[a],hw=x>y;A.f+=x;A.a+=y;B.f+=y;B.a+=x;if(x===y){for(const t of [A,B]){t.o++;t.s=t.s[0]==='D'?'D'+(+t.s.slice(1)+1):'D1'}return}const W=hw?A:B,Z=hw?B:A;W.w++;if(ot&&RULES[L.id].ot)Z.o++;else Z.l++;
 W.s=(W.s[0]==='W'?'W'+(+W.s.slice(1)+1):'W1');Z.s=(Z.s[0]==='L'?'L'+(+Z.s.slice(1)+1):'L1')}
export const points=(L,i)=>L.t[i].w*(RULES[L.id].win||2)+L.t[i].o;
// the table: points (hockey pays one for losing in overtime), then the head-to-heads, then the difference in scores
export function standings(L){const h=(i,j)=>L.res.reduce((s,[a,b,x,y])=>s+(a===i&&b===j?Math.sign(x-y):a===j&&b===i?Math.sign(y-x):0),0);
 return CLUBS.map((_,i)=>i).sort((i,j)=>points(L,j)-points(L,i)||h(j,i)||L.t[j].f-L.t[j].a-L.t[i].f+L.t[i].a||L.t[j].f-L.t[i].f||i-j)}
// who you play next: null when your season is over
export function next(L){if(L.done)return null;if(!L.po){const g=L.sch[L.wk].find(g=>g.includes(L.me));const home=g[0]===L.me,opp=home?g[1]:g[0];return {opp,home,label:`Game ${L.wk+1} of ${L.sch.length}`,po:0,seed:mix(L.seed,L.no*100+L.wk)}}
 const s=L.po.s.find(s=>(s.a===L.me||s.b===L.me)&&!s.win);if(!s)return null;const opp=s.a===L.me?s.b:s.a,n=s.wa+s.wb,mine=s.a===L.me?s.wa:s.wb,his=s.a===L.me?s.wb:s.wa,bo=RULES[L.id].bo,F=L.po.r===2;
 return {opp,home:(s.a===L.me)===(n%2===0),label:(F?'Final':'Semifinal')+(bo>1?`, game ${n+1} (${mine}-${his})`:''),po:L.po.r,elim:his===bo-1,clinch:mine===bo-1,seed:mix(L.seed,L.no*100+60+L.po.r*10+n)}}
const series=(a,b)=>({a,b,wa:0,wb:0,win:null});
// the other games: played out until yours is the next one (or the season is over)
function others(L,mine){const r=rng(mix(L.seed,L.no*1000+L.wk*7+(L.po?500+L.po.r*20+L.po.s.reduce((s,x)=>s+x.wa+x.wb,0):0))),bo=RULES[L.id].bo,out=[];
 if(!L.po){for(const [h,a] of L.sch[L.wk]){if(h===L.me||a===L.me)continue;const [x,y,ot]=sim(L.id,L.r[h],L.r[a],r);put(L,h,a,x,y,ot);L.res.push([h,a,x,y]);out.push([h,a,x,y,ot])}return out}
 for(const s of L.po.s){if(s.a===L.me||s.b===L.me)continue;const goal=mine&&mine.win?9:1;for(let k=0;k<goal&&s.win==null;k++){const [x,y,ot]=sim(L.id,L.r[s.a],L.r[s.b],r,true);x>y?s.wa++:s.wb++;out.push([s.a,s.b,x,y,ot]);if(s.wa===bo)s.win=s.a;else if(s.wb===bo)s.win=s.b}}return out}
function advance(L){while(L.po&&!L.done){const S=L.po.s;if(S.some(s=>s.win==null)){if(S.some(s=>s.win==null&&(s.a===L.me||s.b===L.me)))return;others(L,{win:1});continue}
  if(L.po.r===1){const o=standings(L),[x,y]=[S[0].win,S[1].win].sort((a,b)=>o.indexOf(a)-o.indexOf(b));L.po={r:2,s:[series(x,y)],semi:S}}else{L.done={champ:S[0].win,runner:S[0].win===S[0].a?S[0].b:S[0].a};if(L.done.champ===L.me)L.titles++;L.hist.push({no:L.no,champ:L.done.champ,w:L.t[L.me].w,l:L.t[L.me].l,o:L.t[L.me].o,pl:standings(L).indexOf(L.me)+1,fin:L.done.champ===L.me?'Champions':L.done.runner===L.me?'Lost the final':L.po.semi.some(s=>s.a===L.me||s.b===L.me)?'Lost the semifinal':'Missed the playoffs'});L.hist=L.hist.slice(-20)}}}
/* your game is over: x yours, y theirs. Gives back what happened around it: {others, label, clinched, out, done} */
export function result(L,x,y,{ot=false,st=null}={}){const g=next(L);if(!g||x===y&&(L.po||!RULES[L.id].draw))return null;const bo=RULES[L.id].bo,R={g,x,y,ot,was:standings(L).indexOf(L.me)+1};
 L.st.g++;if(st)for(const k in st)L.st[k]=(L.st[k]||0)+st[k];
 if(!L.po){const h=g.home?L.me:g.opp,a=g.home?g.opp:L.me;put(L,h,a,g.home?x:y,g.home?y:x,ot);L.res.push([h,a,g.home?x:y,g.home?y:x]);R.others=others(L);L.wk++;if(L.wk>=L.sch.length){const o=standings(L).slice(0,4);L.po={r:1,s:[series(o[0],o[3]),series(o[1],o[2])]};R.end=true;R.made=o.includes(L.me);advance(L)}}
 else{const s=L.po.s.find(s=>(s.a===L.me||s.b===L.me)&&!s.win),A=s.a===L.me;(x>y)===A?s.wa++:s.wb++;if(s.wa===bo)s.win=s.a;else if(s.wb===bo)s.win=s.b;R.ser=s;R.others=others(L,{win:s.win!=null});advance(L)}
 R.now=standings(L).indexOf(L.me)+1;R.done=L.done;return R}
// how hard this opponent plays, 0 to about 1.1: your level, his club, and a little more in the playoffs
export const strength=(L,base)=>{const g=next(L);return cl(base+(L.r[g.opp]-.5)*.34+(g.po?.05*g.po:0),0,1.15)};
// a save from another version, or one somebody has edited, must never break the page
export function read(id){let L=null;try{L=JSON.parse(localStorage.getItem('bfss_'+id))}catch(e){}try{if(L&&L.v===1&&L.id===id&&Array.isArray(L.t)&&L.t.length===8&&CLUBS[L.me]){/* a season from before clubs had players */L.v=2;L.you={ov:66,yr:2};L.hist=Array.isArray(L.hist)?L.hist:[];const q=L.r;FO.found(L,CLUBS.map((_,i)=>i===L.me?.42:(q&&+q[i])||.5),mix(L.seed||1,77))}
 if(!L||L.v!==2||L.id!==id||!CLUBS[L.me]||!Array.isArray(L.t)||L.t.length!==8||!Array.isArray(L.sch)||!Array.isArray(L.ro)||L.ro.length!==8||!Array.isArray(L.fa)||!L.you)return null;FO.rate(L);standings(L);next(L);return L}catch(e){return null}}
export const write=L=>{try{localStorage.setItem('bfss_'+L.id,JSON.stringify(L))}catch(e){}};
// your book: every season you have played in this sport, whichever club or league it was in
export const book=id=>{let b=null;try{b=JSON.parse(localStorage.getItem('bfsk_'+id))}catch(e){}return Array.isArray(b)?b.filter(x=>x&&typeof x==='object'):[]};
export const enterBook=(id,h)=>{const b=book(id);b.push({...h,at:Date.now()});try{localStorage.setItem('bfsk_'+id,JSON.stringify(b.slice(-80)))}catch(e){}};
export const drop=id=>{try{localStorage.removeItem('bfss_'+id)}catch(e){}};
