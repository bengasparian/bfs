// The front office behind a season: every club's players, what they are paid, the draft, free agents, trades, how players grow and slip,
// and who wins the awards. Everybody in here is made up. No graphics and nothing hidden: a player is his ratings, and the games use the
// same ratings you see (tests/club_sim.mjs runs a few hundred years of it).
// You are not in the lists: L.you holds your rating, and your club's list is everybody else.
const cl=(x,a,b)=>Math.max(a,Math.min(b,x));
const rng=s=>{let h=s>>>0;return ()=>{h=h+0x6D2B79F5|0;let t=Math.imul(h^h>>>15,1|h);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}};
const FIRST='ABCDEFGHJKLMNRSTVWZ',LAST='Abara Aldous Ansel Arkwell Bannon Barlow Beckford Bellamy Birch Boland Brisk Cantrell Carver Castor Coley Corrigan Cutler Dagan Darrow Deveaux Dorsey Draper Dunmore Eastman Ebner Ellery Fallon Farris Finch Forsyth Galvin Garrow Gentry Gilroy Granger Hadley Harlan Hobbs Holloway Ibarra Ingram Jessup Kagan Kendrick Kirby Lachlan Langston Larkin Lennox Lockhart Lowry Maddox Mallory Marlow Mercer Merrick Nakoa Novak Oakes Okoro Osgood Paxton Pembroke Petrov Quill Radley Ransom Redmond Rhodes Rourke Sabin Sawyer Seward Sorrell Stroud Tamsin Tolliver Trask Ulrich Vance Varga Vickers Waddell Walsh Weston Whitlock Wilder Yates Yarrow Zeller'.split(' ');
export const DEV=['Steady','Quick to improve','Star in the making'];
// each sport: the positions, how many of each start beside you (any: whoever is best), how many you can carry, the money, and the ratings
// that make a position (rating: [name, weight, how much this position leans to it])
const FT={sho:'Shooting',fin:'Finishing',def:'Defense',spd:'Speed'},SK={sho:'Shot',pas:'Passing',spd:'Skating',chk:'Checking'};
export const NAMES={...FT,...SK,drb:'Dribbling',ref:'Reflexes',cov:'Coverage',pow:'Power',hnd:'Hands',blk:'Blocking',rsh:'Pass rush',stp:'Run stopping',tkl:'Tackling',leg:'Leg',acc:'Accuracy',spd:'Speed'};
export const SP={
 ft:{me:'any',need:{any:2},max:5,cap:26,rounds:2,men:4,pos:{G:{n:'Guard',a:{sho:[.32,6],fin:[.20,-3],def:[.20,-5],spd:[.28,6]}},F:{n:'Forward',a:{sho:[.28,0],fin:[.27,1],def:[.25,1],spd:[.20,0]}},C:{n:'Big man',a:{sho:[.14,-8],fin:[.36,7],def:[.34,6],spd:[.16,-7]}}}},
 so:{me:'F',need:{F:1,D:1,G:1},max:6,cap:34,rounds:2,men:4,pos:{F:{n:'Forward',a:{sho:[.34,5],pas:[.24,2],spd:[.26,3],chk:[.16,-6]}},D:{n:'Defenseman',a:{sho:[.14,-7],pas:[.24,1],spd:[.24,0],chk:[.38,7]}},G:{n:'Goalie',a:{ref:[.55,0],cov:[.45,0]}}}},
 pk:{me:'F',need:{M:2,D:1,G:1},max:7,cap:38,rounds:2,men:5,pos:{F:{n:'Forward',a:{sho:[.36,5],drb:[.30,2],spd:[.34,3]}},M:{n:'Midfielder',a:{pas:[.36,4],drb:[.28,2],spd:[.18,0],tkl:[.18,-4]}},D:{n:'Defender',a:{tkl:[.46,6],pas:[.22,-1],spd:[.32,0]}},G:{n:'Goalkeeper',a:{ref:[.55,0],cov:[.45,0]}}}},
 dr:{me:'QB',need:{RB:1,WR:2,TE:1,OL:1,DL:1,LB:1,CB:1,S:1,K:1},max:13,cap:82,rounds:3,men:10,pos:{QB:{n:'Quarterback',a:{acc:[.6,0],leg:[.4,0]}},RB:{n:'Running back',a:{spd:[.5,2],pow:[.5,-2]}},WR:{n:'Receiver',a:{spd:[.45,2],hnd:[.55,-1]}},TE:{n:'Tight end',a:{hnd:[.5,0],blk:[.5,0]}},OL:{n:'Offensive line',a:{blk:[.6,2],pow:[.4,-2]}},DL:{n:'Defensive line',a:{rsh:[.55,0],stp:[.45,0]}},LB:{n:'Linebacker',a:{tkl:[.55,2],cov:[.45,-2]}},CB:{n:'Cornerback',a:{cov:[.6,1],spd:[.4,0]}},S:{n:'Safety',a:{cov:[.5,0],tkl:[.5,0]}},K:{n:'Kicker',a:{leg:[.5,0],acc:[.5,0]}}}}};
// how much each place counts in how good a club is
const WT={ft:{any:1},so:{F:1,D:.9,G:1.5},pk:{F:1.1,M:1,D:1,G:1.4},dr:{QB:2.6,RB:.8,WR:1,TE:.6,OL:1.3,DL:1.1,LB:.8,CB:.9,S:.7,K:.35}};
export const ov=(id,m)=>{const A=SP[id].pos[m.pos].a;let s=0;for(const k in A)s+=m.a[k]*A[k][0];return Math.round(s)};
// what he earns: a star costs a good deal more than two good players
export const wage=o=>Math.max(1,Math.round(Math.pow(Math.max(0,o-50)/7.4,2)));
const pickOf=(a,r)=>a[Math.floor(r()*a.length)];
export function man(L,pos,q,r,o={}){const A=SP[L.id].pos[pos].a,a={};for(const k in A)a[k]=Math.round(cl(q+A[k][1]+(r()+r()-1)*7,30,98));const x=r();
 const m={id:L.nid=(L.nid||0)+1,n:pickOf(FIRST,r)+'. '+pickOf(LAST,r),no:1+Math.floor(r()*(L.id==='dr'?98:L.id==='ft'?54:97)),pos,age:o.age||Math.round(21+r()*r()*14),dv:x<.10?2:x<.36?1:0,a,t:Math.floor(r()*7),f:Math.floor(r()*999),h:+(r()*2-1).toFixed(2),yr:o.yr||1+Math.floor(r()*3),pay:0};
 const w=ov(L.id,m);m.pay=wage(w);return m}
const need=(L,i)=>{const n={...SP[L.id].need};if(i!==L.me){const k=SP[L.id].me;n[k]=(n[k]||0)+1}return n};
export const roomFor=(L,i)=>SP[L.id].max+(i===L.me?0:1);
export const capOf=(L,i)=>SP[L.id].cap+(i===L.me?0:12);
export const payroll=(L,i)=>L.ro[i].reduce((s,m)=>s+m.pay,0);
// who plays: the best man at each place
export function lineup(L,i){const n=need(L,i),R=L.ro[i].slice().sort((a,b)=>ov(L.id,b)-ov(L.id,a)),out=[];for(const k in n)for(let c=0;c<n[k];c++){const j=R.findIndex(m=>k==='any'||m.pos===k);if(j>=0)out.push({k,m:R.splice(j,1)[0]});else out.push({k,m:null})}return out}
export const at=(L,i,k)=>lineup(L,i).filter(x=>x.k===k&&x.m).map(x=>x.m);
export function clubOv(L,i){const W=WT[L.id];let s=0,w=0;for(const {k,m} of lineup(L,i)){s+=W[k]*(m?ov(L.id,m):45);w+=W[k]}if(i===L.me){const k=SP[L.id].me;s+=W[k]*((L.you&&L.you.ov)||66);w+=W[k]}return s/w}
// how strong everybody is against the rest of the league this year, 0 to 1: the number the games and the results elsewhere run on
export function rate(L){const O=L.ro.map((_,i)=>clubOv(L,i)),T=O.filter((_,i)=>i!==L.me),a=T.reduce((s,x)=>s+x,0)/T.length,sd=Math.max(1.8,Math.sqrt(T.reduce((s,x)=>s+(x-a)**2,0)/T.length));L.r=O.map(o=>+cl(.5+.27*(o-a)/sd,.05,.95).toFixed(3));L.ov=O.map(x=>Math.round(x));return L}
// eight clubs' worth of players, from how good each is meant to be (target: 0..1 a club)
export function found(L,target,seed){const r=rng(seed),P=SP[L.id];L.nid=0;L.fa=[];L.ro=target.map((t,i)=>{const n=need(L,i),R=[];for(const k in n)for(let c=0;c<n[k];c++)R.push(man(L,k==='any'?pickOf(Object.keys(P.pos),r):k,62+t*15+(r()-.5)*11,r));
  while(R.length<roomFor(L,i)-1)R.push(man(L,pickOf(Object.keys(P.pos).filter(k=>i!==L.me||k!=='QB'),r),56+r()*8,r));return R});
 for(let i=0;i<8;i++)squeeze(L,i,r);stock(L,r);L.off=null;return rate(L)}
// nobody goes over the money: a club that would sheds pay the honest way, by asking its dearest men to take what fits
const squeeze=(L,i)=>{let g=0;while(payroll(L,i)>capOf(L,i)&&g++<400){const m=L.ro[i].slice().sort((a,b)=>b.pay-a.pay)[0];if(m.pay<=1)break;m.pay--}};
// the free agents: always a few at every place
function stock(L,r,q=0){const P=Object.keys(SP[L.id].pos).filter(k=>k!=='QB'),want=L.id==='dr'?18:12;L.fa=L.fa.filter(m=>m.age<38).sort((a,b)=>ov(L.id,b)-ov(L.id,a)).slice(0,want);let g=0;while((L.fa.length<want||P.some(k=>L.fa.filter(m=>m.pos===k).length<2))&&g++<40){const lack=P.filter(k=>L.fa.filter(m=>m.pos===k).length<2);L.fa.push(man(L,lack.length?lack[0]:pickOf(P,r),55+r()*12+q,r,{age:24+Math.floor(r()*9)}))}for(const m of L.fa){m.ask=wage(ov(L.id,m));m.yr=0}}
const take=(A,id)=>{const j=A.findIndex(m=>m.id===id);return j<0?null:A.splice(j,1)[0]};
// can your club sign him right now, and if not, why not
export function canSign(L,m,ask=m.ask){if(L.ro[L.me].length>=roomFor(L,L.me))return 'Your roster is full. Release somebody first.';if(payroll(L,L.me)+ask>capOf(L,L.me))return `That is $${payroll(L,L.me)+ask-capOf(L,L.me)}M over the cap.`;return ''}
export function sign(L,id,yr=2){const m=L.fa.find(x=>x.id===id);if(!m||canSign(L,m))return false;take(L.fa,id);m.pay=m.ask;m.yr=cl(yr,1,3);delete m.ask;L.ro[L.me].push(m);rate(L);log(L,`Signed ${m.n}, ${SP[L.id].pos[m.pos].n.toLowerCase()}, ${m.yr} year${m.yr>1?'s':''} at $${m.pay}M`);return true}
export function release(L,id){const m=take(L.ro[L.me],id);if(!m)return false;m.ask=wage(ov(L.id,m));m.yr=0;L.fa.unshift(m);rate(L);log(L,`Released ${m.n}`);return true}
const log=(L,t)=>{L.mv=(L.mv||[]).slice(-11);L.mv.push([L.no,t])};
// what a club thinks a man is worth: how good he is, how good he is going to be, and how long he is signed at that price
export const worth=(L,m)=>{const o=ov(L.id,m),g=m.age<=22?3+m.dv*2.4:m.age<=25?1.5+m.dv*1.4:m.age>=34?-4:m.age>=32?-1.8:0,v=Math.pow(Math.max(0,o+g-48)/8,2.1);return v*(m.yr<=0?.8:1)+cl((wage(o)-m.pay)*.10*Math.max(1,m.yr),-1.2,1.5)};
/* a trade, yours for his. {ok, why}: they say yes when what they get is worth it to them, a little more if it leaves them short at a place */
export function trade(L,mine,j,his,go){const a=L.ro[L.me].find(m=>m.id===mine),b=L.ro[j]&&L.ro[j].find(m=>m.id===his);if(!a||!b||j===L.me)return {ok:false,why:''};
 if(payroll(L,L.me)-a.pay+b.pay>capOf(L,L.me))return {ok:false,why:'He does not fit under your cap.'};if(payroll(L,j)-b.pay+a.pay>capOf(L,j)+2)return {ok:false,why:'Your man does not fit under their cap.'};
 if(a.pos!==b.pos&&L.id!=='ft'){const left=L.ro[L.me].filter(m=>m.id!==a.id&&m.pos===a.pos).length,ne=SP[L.id].need[a.pos]||0;if(left<ne)return {ok:false,why:`That leaves you without a ${SP[L.id].pos[a.pos].n.toLowerCase()}.`}}
 const was=clubOv(L,j);const A=L.ro[L.me],B=L.ro[j],ia=A.indexOf(a),ib=B.indexOf(b);A[ia]=b;B[ib]=a;const now=clubOv(L,j);const gain=worth(L,a)-worth(L,b)+(now-was)*.9;const ok=gain>=.35;if(!ok||!go){A[ia]=a;B[ib]=b}else{rate(L);log(L,`Traded ${a.n} for ${b.n}`)}
 return {ok,why:ok?'They like it.':gain>-1.2?'Close. They want a little more.':'They are not interested.',gain}}
// ---------------------------------------------------------------- when a season is over
// one summer older: the young get better, how fast depends on the man; after thirty the legs go first
export function grow(L,r){const out=[];const all=[...L.ro.flatMap((R,i)=>R.map(m=>[m,i])),...L.fa.map(m=>[m,-1])];for(const [m,i] of all){const o=ov(L.id,m);m.age++;const ks=Object.keys(m.a);for(const k of ks){const g=m.age<=22?.5+m.dv*1.3+r()*2:m.age<=25?.1+m.dv*.9+r()*1.6:m.age<=30?r()*1.7-.6:-(m.age-30)*(.42-.10*m.dv)*(k==='spd'||k==='rsh'?1.5:.85)*(.6+r()*.8);m.a[k]=Math.round(cl(m.a[k]+g,30,98))}const d=ov(L.id,m)-o;if(i===L.me&&d)out.push([m.n,m.age,d])}return out.sort((a,b)=>b[2]-a[2])}
// the draft class: a scout sees roughly how good they are and how high they might go, not exactly
function klass(L,r){const P=SP[L.id],ks=Object.keys(P.pos).filter(k=>k!=='QB'),n=P.rounds*8+4,C=[];for(let i=0;i<n;i++){const u=1-i/n,m=man(L,ks[(i*5+Math.floor(r()*ks.length))%ks.length],51+u*u*15+(r()-.5)*5,r,{age:19+Math.floor(r()*4),yr:3});m.dv=r()<.10+u*.22?2:r()<.55?1:0;const o=ov(L.id,m);m.pay=Math.max(1,Math.round(wage(o)*.6));const e=Math.round((r()+r()-1)*6);m.sc=[o+e-4,o+e+4];m.pt=cl(Math.round((o-52)/7+m.dv*1.3+(r()-.5)*1.6),0,4);C.push(m)}return C.sort((a,b)=>rank(b)-rank(a))}
const rank=m=>(m.sc[0]+m.sc[1])/2+m.pt*2.2;
export const POT=['Depth','Useful','Starter','Star','Superstar'];
/* the summer, one step at a time: L.off={st}. keep: your men whose deals are up; draft; market (three days); you: your own deal is up. */
export function summer(L,order,you={}){const r=rng((L.seed||1)*31+L.no*977),up=grow(L,r);for(const R of L.ro)for(const m of R)m.yr--;
 for(let i=0;i<8;i++){if(i===L.me)continue;const R=L.ro[i],keep=[];const lead=lineup(L,i).map(x=>x.m);for(const m of R){if(m.yr>0){keep.push(m);continue}const ask=wage(ov(L.id,m)),rest=keep.reduce((s,x)=>s+x.pay,0)+R.filter(x=>x.yr>0&&!keep.includes(x)).reduce((s,x)=>s+x.pay,0);if(lead.includes(m)&&m.age<35&&rest+ask<=capOf(L,i)&&r()<.72){m.pay=ask;m.yr=1+Math.floor(r()*3);keep.push(m)}else{m.ask=ask;m.yr=0;L.fa.push(m)}}L.ro[i]=keep}
 L.fa=L.fa.filter(m=>m.age<37);
 L.off={st:'keep',up:up.filter(x=>x[2]>0).slice(0,3).concat(up.filter(x=>x[2]<0).slice(-2)),order:order.slice().reverse(),pk:0,cl:klass(L,r),got:[],day:0,rs:Math.floor(r()*1e9)};
 L.you=L.you||{};L.you.yr=(L.you.yr||2)-1;return L}
export const expiring=L=>L.ro[L.me].filter(m=>m.yr<=0);
export const askOf=(L,m)=>wage(ov(L.id,m));
export function keep(L,id,yes){const m=L.ro[L.me].find(x=>x.id===id);if(!m)return '';if(!yes){take(L.ro[L.me],id);m.ask=askOf(L,m);m.yr=0;L.fa.push(m);log(L,`Let ${m.n} go`);return ''}
 const rest=L.ro[L.me].reduce((s,x)=>s+(x.id!==id&&x.yr>0?x.pay:0),0);if(rest+askOf(L,m)>capOf(L,L.me))return 'That does not fit under the cap.';m.pay=askOf(L,m);m.yr=2;log(L,`Kept ${m.n} for two years at $${m.pay}M`);return ''}
export const toDraft=L=>{for(const m of expiring(L))keep(L,m.id,false);L.off.st='draft';auto(L)};
// whose pick it is: the worst club first, every round
export const onClock=L=>L.off&&L.off.st==='draft'&&L.off.pk<SP[L.id].rounds*8?L.off.order[L.off.pk%8]:null;
// a club takes the best man left, leaning to a place where it is thin
const wants=(L,i,m)=>{const s=at(L,i,L.id==='ft'?'any':m.pos).map(x=>ov(L.id,x)),low=s.length?Math.min(...s):48;return rank(m)+cl((66-low)*.35,-3,6)};
function pickFor(L,i,m){take(L.off.cl,m.id);const n=L.off.pk+1;L.off.pk++;L.off.got.push([n,i,m.n,m.pos,ov(L.id,m)]);m.dr=[L.no,n];L.ro[i].push(m);return m}
function auto(L){let c;while((c=onClock(L))!=null&&c!==L.me){const m=L.off.cl.slice().sort((a,b)=>wants(L,c,b)-wants(L,c,a))[0];pickFor(L,c,m)}if(c==null){L.off.cl.forEach(m=>{m.ask=1;m.yr=0;L.fa.push(m)});L.off.cl=[];L.off.st='trim'}}
export function draft(L,id){if(onClock(L)!==L.me)return false;const m=L.off.cl.find(x=>x.id===id);if(!m)return false;pickFor(L,L.me,m);log(L,`Drafted ${m.n}, ${SP[L.id].pos[m.pos].n.toLowerCase()}, No. ${m.dr[1]}`);auto(L);return true}
// after the draft you may be carrying too many (rookies count): the market opens once you fit
export const over=L=>({men:Math.max(0,L.ro[L.me].length-roomFor(L,L.me)),pay:Math.max(0,payroll(L,L.me)-capOf(L,L.me))});
export const toMarket=L=>{const o=over(L);if(o.men||o.pay)return false;for(const m of L.fa)m.ask=Math.max(1,m.ask||wage(ov(L.id,m)));L.off.st='market';L.off.day=1;return true};
// a day in the market: every other club, neediest first, signs the one man who helps it most; whoever is left asks for a little less
export function day(L){const O=L.off,r=rng(O.rs+O.day*7);const S=L.ro.map((_,i)=>i).filter(i=>i!==L.me).sort((a,b)=>clubOv(L,a)-clubOv(L,b));const news=[];
 for(const i of S)for(let turn=0;turn<2;turn++){const have=clubOv(L,i),room=capOf(L,i)-payroll(L,i),full=L.ro[i].length>=roomFor(L,i);let b=null,g=.25;for(const m of L.fa){if(m.ask>room||m.pos==='QB'&&L.id!=='dr')continue;L.ro[i].push(m);const d=clubOv(L,i)-have;L.ro[i].pop();const v=d+(full?0:.05*(ov(L.id,m)-55)/10);if(v>g){g=v;b=m}}
   if(!b)break;take(L.fa,b.id);b.pay=b.ask;b.yr=1+Math.floor(r()*3);delete b.ask;L.ro[i].push(b);if(L.ro[i].length>roomFor(L,i)){const w=worst(L,i);take(L.ro[i],w.id);w.ask=wage(ov(L.id,w));w.yr=0;L.fa.push(w)}news.push([i,b.n,b.pos,b.pay,ov(L.id,b)])}
 for(const m of L.fa)m.ask=Math.max(1,Math.floor(m.ask*.86));O.day++;O.news=news;if(O.day>3)O.st=(L.you.yr||0)<=0?'you':'ready';rate(L);return news}
// the man a club can best do without
function worst(L,i){const on=new Set(lineup(L,i).map(x=>x.m&&x.m.id)),R=L.ro[i].filter(m=>!on.has(m.id));return (R.length?R:L.ro[i]).slice().sort((a,b)=>ov(L.id,a)-ov(L.id,b)+(a.dr&&a.dr[0]===L.no?4:0)-(b.dr&&b.dr[0]===L.no?4:0))[0]}
/* your own deal is up: who wants you. The better you were, the better the clubs that call. {club, r, why} */
export function offers(L){const o=(L.you.ov||66),r=rng(L.off.rs+99),R=L.ro.map((_,i)=>i).filter(i=>i!==L.me).sort((a,b)=>L.r[b]-L.r[a]);const k=o>=84?3:o>=76?2:o>=70?1:0,out=[];const pool=R.slice(Math.max(0,3-k*1),7);for(let i=0;i<2&&pool.length;i++)out.push(pool.splice(Math.floor(r()*r()*pool.length),1)[0]);return out}
/* you change clubs: the man who had your place there goes the other way */
export function join(L,j){if(j===L.me){L.you.yr=2;if(L.off&&L.off.st==='you')L.off.st='ready';return}const old=L.me,k=SP[L.id].me,his=(k==='any'?lineup(L,j)[0].m:at(L,j,k)[0]);L.me=j;if(his){take(L.ro[j],his.id);his.yr=Math.max(1,his.yr);L.ro[old].push(his)}
 while(L.ro[j].length>roomFor(L,j)){const w=worst(L,j);take(L.ro[j],w.id);w.ask=wage(ov(L.id,w));w.yr=0;L.fa.push(w)}while(payroll(L,j)>capOf(L,j)){const m=L.ro[j].slice().sort((a,b)=>b.pay-a.pay)[0];if(m.pay<=1)break;m.pay--}
 L.you.yr=2;if(L.off&&L.off.st==='you')L.off.st='ready';fill(L);rate(L);log(L,'You signed with a new club')}
// before a ball is thrown everybody has somebody at every place: camp bodies on the minimum if it comes to that
export function fill(L){const r=rng((L.seed||1)+L.no*41+7);const P=Object.keys(SP[L.id].pos),c=[];for(let i=0;i<8;i++){const n=need(L,i);for(const k in n){let have=L.ro[i].filter(m=>k==='any'||m.pos===k).length;while(have<n[k]){const m=man(L,k==='any'?pickOf(P,r):k,54+r()*5+(k==='QB'?8:0),r,{yr:1});m.pay=1;L.ro[i].push(m);have++;if(i===L.me)c.push(m.n)}}
   while(L.ro[i].length>roomFor(L,i)+(i===L.me?1:0)){const w=worst(L,i);take(L.ro[i],w.id);w.ask=wage(ov(L.id,w));w.yr=0;L.fa.push(w)}}return c}
const under=(L,i)=>{let g=0;while(payroll(L,i)>capOf(L,i)-3&&g++<12){const on=new Set(lineup(L,i).map(x=>x.m&&x.m.id)),b=L.ro[i].filter(m=>!on.has(m.id)&&m.pay>1).sort((a,b)=>b.pay-a.pay)[0],m=b||L.ro[i].slice().sort((a,b)=>b.pay-a.pay)[0];take(L.ro[i],m.id);m.ask=wage(ov(L.id,m));m.yr=0;L.fa.push(m)}};
export function ready(L){for(let i=0;i<8;i++)if(i!==L.me)under(L,i);const c=fill(L);stock(L,rng((L.seed||1)+L.no*53+3));L.off=null;rate(L);return c}
/* ---------------------------------------------------------------- awards. st: your totals, g your games. The other clubs' best men get the
   numbers men that good put up; the award goes to the most valuable season: what he did, and how often his club won. */
const LINE={ft:(o,r)=>({pts:+(3.4+(o-60)*.17+r*1.2).toFixed(1)}),so:(o,r)=>({pts:+(.7+(o-60)*.045+r*.45).toFixed(1)}),pk:(o,r)=>({pts:+(.6+(o-60)*.034+r*.4).toFixed(1)}),dr:(o,r)=>({yds:Math.round(135+(o-60)*3.6+r*36),td:+(.9+(o-60)*.045+r*.4).toFixed(1)})};
export const value=(id,x)=>id==='dr'?x.yds/25+x.td*4:id==='ft'?x.pts*2.2:x.pts*7;
export function leaders(L,recs,st,name){const r=rng((L.seed||1)+L.no*613),g=Math.max(1,st.g||0),k=SP[L.id].me,rows=[];L.ro.forEach((_,i)=>{if(i===L.me)return;const m=k==='any'?lineup(L,i)[0].m:at(L,i,k)[0];if(!m)return;rows.push({i,n:m.n,...LINE[L.id](ov(L.id,m),r()-.3),wp:recs[i]})});
 const me={i:L.me,n:name||'You',me:1,wp:recs[L.me],...(L.id==='dr'?{yds:Math.round((st.yds||0)/g),td:+((st.td||0)/g).toFixed(1)}:L.id==='ft'?{pts:+((st.pts||0)/g).toFixed(1)}:{pts:+(((st.goals||0)+(L.id==='pk'?0:st.ast||0))/g).toFixed(1)})};rows.push(me);
 for(const x of rows)x.v=value(L.id,x)+x.wp*10;rows.sort((a,b)=>b.v-a.v);const by=k=>rows.slice().sort((a,b)=>b[k]-a[k])[0];const aw=[];if(rows[0].me)aw.push('Most Valuable Player');if(L.id==='dr'){if(by('yds').me)aw.push('Passing title')}else if(by('pts').me)aw.push(L.id==='ft'?'Scoring title':L.id==='pk'?'Golden Boot':'Points title');if(rows.findIndex(x=>x.me)<3)aw.push('All-League');return {rows:rows.slice(0,5),aw}}
