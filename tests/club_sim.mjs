// Runs clubs for many years on web3d/club.js and season.js: money, rosters, the draft, the market, ageing, trades and the awards.
import * as S from '../web3d/season.js';import * as C from '../web3d/club.js';
let bad=0;const ok=(c,t)=>{console.log((c?'OK   ':'BAD  ')+t);if(!c)bad++};let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
globalThis.localStorage={m:{},getItem(k){return this.m[k]??null},setItem(k,v){this.m[k]=v},removeItem(k){delete this.m[k]}};
const LINE={ft:()=>({pts:7,ast:2}),so:()=>({goals:1.2,ast:.6}),pk:()=>({goals:1,ast:.6}),dr:()=>({yds:210,td:1.7})};
for(const id of ['ft','so','pk','dr']){const N=60,Y=12;let capBad=0,sizeBad=0,holeBad=0,stuck=0,mvp=0,champs=new Set(),rep=0,seas=0,avg=[],top=[],trOk=0,trN=0,fleece=0,rook=[],r1=[],r3=[],mv=0,ages=[],bytes=0,all=0,aw=0;
 for(let k=0;k<N;k++){const L=k%3?S.create(id,k%8,{seed:rnd()*1e9|0}):S.enter(id,{seed:rnd()*1e9|0,ov:60+rnd()*25});L.you.ov=66+Math.floor(rnd()*16);let last=-1;
  for(let y=0;y<Y;y++){for(let i=0;i<8;i++){if(C.payroll(L,i)>C.capOf(L,i)+(i===L.me?6:2))capBad++;if(L.ro[i].length>C.roomFor(L,i)+1)sizeBad++;for(const q of C.lineup(L,i))if(!q.m)holeBad++;avg.push(L.ov[i])}top.push(Math.max(...L.ov)-Math.min(...L.ov));ages.push(...L.ro.flat().map(m=>m.age));bytes=Math.max(bytes,JSON.stringify(L).length);
   let g,q=0;while((g=S.next(L))&&q++<60){const [x,z,ot]=S.sim(id,.5,L.r[g.opp],rnd);S.result(L,x,z,{ot,st:LINE[id]()})}if(!L.done){stuck++;break}seas++;champs.add(L.done.champ);if(L.done.champ===last)rep++;last=L.done.champ;
   // a trade that takes their best for your worst must be refused
   {const a=L.ro[L.me].slice().sort((a,b)=>C.worth(L,a)-C.worth(L,b))[0],j=(L.me+1)%8,b=L.ro[j].slice().sort((a,b)=>C.worth(L,b)-C.worth(L,a))[0];if(C.trade(L,a.id,j,b.id).ok&&C.worth(L,b)>C.worth(L,a)+1.5)fleece++;for(const m of L.ro[L.me])for(const h of L.ro[j]){trN++;if(C.trade(L,m.id,j,h.id).ok)trOk++}}
   const h=S.wrap(L,'You');if(h.aw.includes('Most Valuable Player'))mvp++;aw+=h.aw.length;for(const m of C.expiring(L).slice())C.keep(L,m.id,C.ov(id,m)>66);C.toDraft(L);let d=0;while(C.onClock(L)===L.me&&d++<9){C.draft(L,L.off.cl[0].id)}for(const [n,,,,o] of L.off.got){(n<=4?r1:n>8?r3:rook).push(o)}
   if(L.off.st!=='trim')stuck++;let t=0;while((C.over(L).men||C.over(L).pay)&&t++<20){const m=L.ro[L.me].slice().sort((a,b)=>C.ov(id,a)-C.ov(id,b))[0];C.release(L,m.id)}if(!C.toMarket(L))stuck++;for(let i=0;i<3;i++){for(const m of L.fa.slice().sort((a,b)=>C.ov(id,b)-C.ov(id,a)))if(!C.canSign(L,m)){C.sign(L,m.id,2);break}C.day(L)}
   if(L.off.st==='you'){mv++;const o=C.offers(L);if(o.length!==2||o.includes(L.me))stuck++;C.join(L,rnd()<.4?o[0]:L.me)}if(L.off.st!=='ready')stuck++;all+=8;S.again(L);S.write(L);const B=S.read(id);if(!B||JSON.stringify(B.ro)!==JSON.stringify(L.ro))stuck++}}
 const M=a=>a.reduce((s,x)=>s+x,0)/a.length;
 ok(!stuck,`${id}: ${seas} seasons run through every step of the summer`);ok(!capBad,`${id}: nobody plays over the cap`);ok(!sizeBad&&!holeBad,`${id}: every club has somebody at every place, nobody carries too many`);
 ok(M(avg)>60&&M(avg)<76&&Math.abs(M(avg.slice(-400))-M(avg.slice(0,400)))<6,`${id}: the league stays about as good (${M(avg).toFixed(1)}; best club ${M(top).toFixed(1)} above the worst)`);
 ok(champs.size===8&&rep/seas<.35,`${id}: different champions (${(100*rep/seas).toFixed(0)}% repeat)`);ok(M(r1)>M(rook)&&M(rook)>=M(r3)-1,`${id}: high picks are better: top four ${M(r1).toFixed(1)}, rest of round one ${M(rook).toFixed(1)}, later ${M(r3).toFixed(1)}`);
 ok(!fleece&&trOk/trN>.05&&trOk/trN<.6,`${id}: they take ${(100*trOk/trN).toFixed(0)}% of straight swaps and never a bad one`);ok(mvp/seas>.02&&mvp/seas<.6,`${id}: a middling year is MVP ${(100*mvp/seas).toFixed(0)}%, ${(aw/seas).toFixed(2)} awards a year`);
 console.log(`     age ${M(ages).toFixed(1)}, a save is ${(bytes/1024).toFixed(1)} KB, ${mv} times out of contract`)}
{const L=S.create('dr',1,{seed:5});delete L.ro;delete L.fa;delete L.you;L.v=1;localStorage.setItem('bfss_dr',JSON.stringify(L));const B=S.read('dr');ok(B&&B.v===2&&B.ro.length===8,'a season from before clubs had players still opens')}
process.exit(bad?1:0);
