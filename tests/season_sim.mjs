// Plays hundreds of whole seasons on web3d/season.js and checks the table, the bracket and the scores: node tests/season_sim.mjs
import * as S from '../web3d/season.js';
let bad=0;const ok=(c,t)=>{console.log((c?'OK   ':'BAD  ')+t);if(!c)bad++};let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
for(const len of [7,14]){const W=S.schedule(len,rnd()*1e9|0),c={},h=Array(8).fill(0);let one=true;for(const g of W){const s=new Set(g.flat());if(s.size!==8||g.length!==4)one=false;for(const [a,b] of g){const k=Math.min(a,b)+'-'+Math.max(a,b);c[k]=(c[k]||0)+1;h[a]++}}
 ok(one&&Object.keys(c).length===28&&Object.values(c).every(n=>n===len/7),`${len} games: everybody plays once a round and meets everybody ${len/7}x`);ok(h.every(n=>len===14?n===7:n>=2&&n<=5),`home games ${h.join(' ')}`)}
for(const id of ['ft','dr','so']){let sea=0,ch=0,po=0,top=0,best=0,tot=0,n=0,bal=true,ties=0,ck=true;const mar=[];
 for(let k=0;k<400;k++){const L=S.create(id,k%8,{len:k%2?7:14,lv:3,seed:rnd()*1e9|0});for(let y=0;y<2;y++){let g,guard=0;while((g=S.next(L))&&guard++<60){const p=.5;let [x,z,ot]=S.sim(id,.5,L.r[g.opp],rnd);const J=JSON.parse(JSON.stringify(L));Object.assign(L,J);S.result(L,x,z,{ot});for(const o of L.res.slice(-3)){tot+=o[2]+o[3];n++;mar.push(Math.abs(o[2]-o[3]));if(o[2]===o[3])ties++}}
  sea++;if(!L.done||guard>59)ck=false;else{if(L.done.champ===L.me)ch++;const s=S.standings(L);if(s.slice(0,4).includes(L.me))po++;if(!s.slice(0,4).includes(L.done.champ))ck=false;if(L.r.indexOf(Math.max(...L.r))===L.done.champ)best++}
  const w=L.t.reduce((a,t)=>a+t.w,0),l=L.t.reduce((a,t)=>a+t.l+t.o,0),f=L.t.reduce((a,t)=>a+t.f-t.a,0);if(w!==l||w!==L.len*4||f)bal=false;S.again(L)}}
 ok(bal,`${id}: wins and losses balance in every table`);ok(ck,`${id}: every season ends with a champion who made the playoffs`);ok(!ties,`${id}: no ties`);
 ok(ch/sea>.03&&ch/sea<.25,`${id}: an average club wins the title ${(100*ch/sea).toFixed(0)}% of the time, reaches the playoffs ${(100*po/sea).toFixed(0)}%`);ok(best/sea>.2,`${id}: the best club wins it ${(100*best/sea).toFixed(0)}%`);mar.sort((a,b)=>a-b);console.log(`     ${(tot/n).toFixed(1)} points a game, middle margin ${mar[mar.length>>1]}`)}
globalThis.localStorage={m:{},getItem(k){return this.m[k]??null},setItem(k,v){this.m[k]=v},removeItem(k){delete this.m[k]}};
for(const v of ['','{','null','{"v":1}','{"v":1,"id":"ft","me":2,"t":[],"sch":[]}','{"v":1,"id":"ft","me":2,"t":[1,2,3,4,5,6,7,8],"sch":[]}']){localStorage.m.bfss_ft=v;let r;try{r=S.read('ft')}catch(e){r=e}if(r!==null){ok(false,'broken save '+v)}}
const L=S.create('ft',2);S.write(L);ok(S.read('ft').seed===L.seed,'a save reads back, broken ones are ignored');process.exit(bad?1:0);
