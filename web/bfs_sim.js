/* ==================================================================== BFS season simulator: playoff odds, and "play it out yourself"
   The engine below plays the rest of a season thousands of times with BFS's win chances and each league's own playoff format. The same
   file is run by research/sim_bt.py on past seasons (node), so the tested code is the live code. It holds:
   every team is a bit better or worse than its rating in each simulated season (sd, in Power units; research/bt_ranges.py), a team's
   record so far, the games left, who gets in, and the bracket. */
(()=>{
function ENGINE(){
const EAST={nba:['Atlantic','Central','Southeast'],nhl:['Atlantic Division','Metropolitan Division']};
const NFLD={'AFC East':['BUF','MIA','NE','NYJ'],'AFC North':['BAL','CIN','CLE','PIT'],'AFC South':['HOU','IND','JAX','TEN'],'AFC West':['DEN','KC','LAC','LV'],
 'NFC East':['DAL','NYG','PHI','WAS'],'NFC North':['CHI','DET','GB','MIN'],'NFC South':['ATL','CAR','NO','TB'],'NFC West':['ARI','LA','SEA','SF']};
const NFLDIV={};Object.keys(NFLD).forEach(d=>NFLD[d].forEach(t=>NFLDIV[t]=d));
// sd: how far a team's true strength sits from its rating; ot: the share of NHL games that go past 60 minutes (the loser gets a point)
const CFG={nba:{sd:2.1,div:1},wnba:{sd:3.5},nhl:{sd:.28,ot:.225,div:1},mlb:{sd:.26,div:1},nfl:{sd:3.5,div:1}};
const HOME={3:{all:[1,1,1],mid:[1,0,1]},5:{std:[1,1,0,0,1]},7:{std:[1,1,0,0,1,0,1],two3:[1,1,0,0,0,1,1]}};
const divOf=(sp,t,m)=>sp==='nfl'?NFLDIV[t]||'':m.conf||'';
const confOf=(sp,d)=>sp==='nfl'?d.slice(0,3):sp==='mlb'?(d.startsWith('American')?'American League':'National League'):sp==='wnba'?'':(EAST[sp]||[]).includes(d)?'East':'West';
function rng(seed){let a=seed>>>0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
/* sim(sport, D, {n, seed, picks:{'home|away|t':'h'|'a'}, watch}) -> per team: make, div, bye (or straight into the bracket), title, average wins and the
   middle 80%; watch = how many of the next games to measure: how much each one moves the two teams' chances */
function sim(sp,D,o={}){
 const c=CFG[sp],T=D.teams,ids=Object.keys(T),n=ids.length,ix={},N=o.n||4000,seed=o.seed||20261222,M=D.model,sd=o.sd!=null?o.sd:c.sd,picks=o.picks||{};
 ids.forEach((t,i)=>ix[t]=i);
 const P=Float64Array.from(ids,t=>T[t].P),W0=Float64Array.from(ids,t=>T[t].w||0),L0=Float64Array.from(ids,t=>T[t].l||0),T0=Float64Array.from(ids,t=>T[t].t||0),O0=Float64Array.from(ids,t=>T[t].otl||0);
 const dv=ids.map(t=>divOf(sp,t,T[t])),cf=dv.map(d=>confOf(sp,d)),hockey=sp==='nhl';
 const H0=new Float64Array(n*n),C0=new Float64Array(n),CG0=new Float64Array(n);    // head-to-head wins, conference wins and games
 const add=(H,C,CG,i,j,w)=>{H[i*n+j]+=w;H[j*n+i]+=1-w;if(cf[i]===cf[j]){C[i]+=w;C[j]+=1-w;CG[i]++;CG[j]++}};
 for(const g of D.games||[]){if(g[7])continue;const i=ix[g[2]],j=ix[g[3]];if(i==null||j==null||g[4]==null)continue;add(H0,C0,CG0,i,j,g[4]>g[5]?1:g[4]<g[5]?0:.5)}
 const rest=(D.rest||[]).filter(r=>ix[r[1]]!=null&&ix[r[2]]!=null),m=rest.length,hi=new Int32Array(m),ai=new Int32Array(m),z=new Float64Array(m),pk=new Int8Array(m);
 rest.forEach((r,k)=>{hi[k]=ix[r[1]];ai[k]=ix[r[2]];z[k]=r[3]?0:M.hfa;pk[k]=({h:1,a:2})[picks[r[1]+'|'+r[2]+'|'+r[0]]]||0});
 const K=Math.min(m,o.watch||0),wh=new Float64Array(K),wm=new Float64Array(K*4);      // home wins; makes: home|home won, away|home won, home|away won, away|away won
 const make=new Float64Array(n),dw=new Float64Array(n),bye=new Float64Array(n),ttl=new Float64Array(n),fin=new Float64Array(n),sumW=new Float64Array(n),keep=new Float32Array(N*n);
 const e=new Float64Array(n),W=new Float64Array(n),O=new Float64Array(n),H=new Float64Array(n*n),C=new Float64Array(n),CG=new Float64Array(n),L=new Float64Array(n),key=new Float64Array(n),sub=new Float64Array(n),tie=new Float64Array(n),res=new Uint8Array(m);
 let R=null,sp2=null;const norm=()=>{if(sp2!=null){const v=sp2;sp2=null;return v}const u=Math.sqrt(-2*Math.log(1-R())),a=2*Math.PI*R();sp2=u*Math.sin(a);return u*Math.cos(a)};
 const pw=(h,a,ed)=>1/(1+Math.exp(-M.s*(P[h]+e[h]-P[a]-e[a]+ed)));
 // order a group: win percentage (points in hockey, then wins), then head to head among the tied teams, then conference record, then a coin
 const order=g=>{const s=g.slice().sort((x,y)=>key[y]-key[x]);for(let i=0;i<s.length;){let j=i+1;while(j<s.length&&Math.abs(key[s[j]]-key[s[i]])<1e-9)j++;
   if(j-i>1){const q=s.slice(i,j);q.forEach(x=>{let w=0,k=0;q.forEach(y=>{if(x!==y){w+=H[x*n+y];k+=H[x*n+y]+H[y*n+x]}});sub[x]=(k?w/k:.5)+(CG[x]?C[x]/CG[x]:.5)*1e-3+tie[x]*1e-6});q.sort((x,y)=>sub[y]-sub[x]);for(let k=0;k<q.length;k++)s[i+k]=q[k]}i=j}return s};
 const series=(a,b,h)=>{const need=(h.length+1)/2;let x=0,y=0;for(const at of h){if(R()<pw(a,b,at?M.hfa:-M.hfa))x++;else y++;if(x===need)return a;if(y===need)return b}return a};   // a has home edge
 const better=(a,b)=>key[a]>key[b]||key[a]===key[b]&&tie[a]>tie[b]?[a,b]:[b,a],bo=(a,b,h)=>{const [x,y]=better(a,b);return series(x,y,h)};
 const groups=k=>{const g={};k.forEach((v,i)=>(g[v]=g[v]||[]).push(i));return Object.values(g)},DV=groups(dv),CF=groups(cf);
 for(let s=0;s<N;s++){
  R=rng(seed+s*7919);sp2=null;for(let i=0;i<n;i++){e[i]=norm()*sd;tie[i]=R()}
  W.set(W0);O.set(O0);L.set(L0);H.set(H0);C.set(C0);CG.set(CG0);
  for(let k=0;k<m;k++){const h=hi[k],a=ai[k],u=R(),hw=pk[k]?pk[k]===1:u<pw(h,a,z[k]),ot=hockey&&R()<c.ot;res[k]=hw?1:0;const w=hw?h:a,l=hw?a:h;W[w]++;if(ot)O[l]++;else L[l]++;add(H,C,CG,h,a,hw?1:0)}
  for(let i=0;i<n;i++){const g=W[i]+L[i]+T0[i]+(hockey?O[i]:0);key[i]=hockey?2*W[i]+O[i]+W[i]*1e-3:g?(W[i]+.5*T0[i])/g:0;sumW[i]+=W[i];keep[s*n+i]=hockey?2*W[i]+O[i]:W[i]}
  const In=[],champs=[];
  if(c.div)DV.forEach(g=>dw[order(g)[0]]++);
  if(sp==='wnba'){const q=order(CF[0]).slice(0,8),r1=(a,b)=>series(q[a],q[b],HOME[3].mid);In.push(...q);bye[q[0]]++;
   const A=bo(r1(0,7),r1(3,4),HOME[5].std),B=bo(r1(1,6),r1(2,5),HOME[5].std);fin[A]++;fin[B]++;ttl[bo(A,B,HOME[7].std)]++}
  else{CF.forEach(g=>{
    if(sp==='nba'){const q=order(g),one=(a,b)=>R()<pw(a,b,M.hfa)?a:b,s7=one(q[6],q[7]),lo=s7===q[6]?q[7]:q[6],s8=one(lo,one(q[8],q[9])),Q=q.slice(0,6).concat(s7,s8);for(let i=0;i<6;i++)bye[q[i]]++;In.push(...Q);
     const f=(a,b)=>series(Q[a],Q[b],HOME[7].std);champs.push(bo(bo(f(0,7),f(3,4),HOME[7].std),bo(f(1,6),f(2,5),HOME[7].std),HOME[7].std))}
    else if(sp==='nhl'){const D2=DV.filter(d=>cf[d[0]]===cf[g[0]]).map(order),top=D2.map(d=>d.slice(0,3)),wc=order(D2.flatMap(d=>d.slice(3))).slice(0,2);if(better(top[0][0],top[1][0])[0]!==top[0][0])top.reverse();In.push(...top.flat(),...wc);
     const dvw=(t,w)=>bo(series(t[0],w,HOME[7].std),series(t[1],t[2],HOME[7].std),HOME[7].std);champs.push(bo(dvw(top[0],wc[1]),dvw(top[1],wc[0]),HOME[7].std))}
    else if(sp==='nfl'){const win=DV.filter(d=>cf[d[0]]===cf[g[0]]).map(d=>order(d)[0]),q=order(win).concat(order(g.filter(i=>!win.includes(i))).slice(0,3));bye[q[0]]++;In.push(...q);
     const one=(a,b)=>R()<pw(q[a],q[b],M.hfa)?a:b;let r=[0,one(1,6),one(2,5),one(3,4)].sort((a,b)=>a-b);r=[one(r[0],r[3]),one(r[1],r[2])].sort((a,b)=>a-b);champs.push(q[one(r[0],r[1])])}
    else{const win=DV.filter(d=>cf[d[0]]===cf[g[0]]).map(d=>order(d)[0]),q=order(win).concat(order(g.filter(i=>!win.includes(i))).slice(0,3));bye[q[0]]++;bye[q[1]]++;In.push(...q);
     const a=series(q[0],series(q[3],q[4],HOME[3].all),HOME[5].std),b=series(q[1],series(q[2],q[5],HOME[3].all),HOME[5].std);champs.push(bo(a,b,HOME[7].two3))}});
   const [A,B]=better(champs[0],champs[1]);fin[A]++;fin[B]++;ttl[sp==='nfl'?(R()<pw(A,B,0)?A:B):series(A,B,sp==='mlb'?HOME[7].two3:HOME[7].std)]++}
  for(const i of In)make[i]++;
  if(K){tie.fill(0);for(const i of In)tie[i]=1;for(let k=0;k<K;k++){const w=res[k];wh[k]+=w;wm[k*4+(w?0:2)]+=tie[hi[k]];wm[k*4+(w?1:3)]+=tie[ai[k]]}}}
 const out={},col=new Float32Array(N);
 ids.forEach((t,i)=>{for(let s=0;s<N;s++)col[s]=keep[s*n+i];col.sort();out[t]={make:make[i]/N,div:dw[i]/N,bye:bye[i]/N,fin:fin[i]/N,title:ttl[i]/N,w:sumW[i]/N,mid:col[N>>1],lo:col[Math.floor(N*.1)],hi:col[Math.floor(N*.9)],dv:dv[i],cf:cf[i]}});
 const games=[];for(let k=0;k<K;k++){const a=wh[k],b=N-a;games.push({r:rest[k],p:a/N,h:[a?wm[k*4]/a:null,b?wm[k*4+2]/b:null],a:[b?wm[k*4+3]/b:null,a?wm[k*4+1]/a:null]})}   // each team: chance with a win, chance with a loss
 return {teams:out,games,left:m,n:N}}
return {sim,CFG,divOf,confOf}}
const X=ENGINE();X.src=ENGINE.toString();globalThis.BFSSIM=X;
})();
