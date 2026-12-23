// Boxing careers with no graphics: node tests/career_sim.mjs [careers a kind]. You win a fight by how good the man is; nothing may break on the way
globalThis.localStorage={m:{},getItem(k){return this.m[k]??null},setItem(k,v){this.m[k]=String(v)},removeItem(k){delete this.m[k]}};
const C=await import('../web3d/contender.js');const N=+process.argv[2]||60,rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};let bad=0;const no=(...a)=>{if(bad++<12)console.log('BAD',...a)};
for(const [name,q,grow,how] of [['weak',.12,.004,0],['fair',.40,.010,1],['good',.62,.014,1],['great',.85,.012,2]]){let F=0,champ=0,def=0,best=0,W=0,first=0,mx=0;for(let i=0;i<N;i++){const r=rng(i*7919+3),A=C.CAREER();let K=C.create({lv:1+i%5,rnd:r}),me=q,ch=0;
  for(let k=0;k<200&&!K.over;k++){C.write(K);K=C.read();if(!K){no("save");break}
   if(new Set(K.rk).size!==C.TOP||K.rk.length!==C.TOP||K.rk.includes(K.champ)||K.rk.some(id=>!C.who(K,id)))no('rankings',name,i,k,K.rk.join());if(!K.belt&&!C.who(K,K.champ))no('no champion',name,i,k);if(K.belt&&K.rank)no('belt and rank');if(!K.off.length||K.off.length>3||K.off.some(o=>!C.who(K,o.id)))no('offers',JSON.stringify(K.off));
   if(new Set(K.men.map(m=>m.n)).size!==K.men.length)no('two men with one name');const h=A.page(K)+A.ranks(K)+A.label(K);if(/undefined|NaN|null/.test(h))no('page',h.match(/.{30}(undefined|NaN|null).{30}/)[0]);
   A.act(K,{cr:'pick',i:how===0?K.off.length-1:how===1?0:Math.floor(r()*K.off.length)});const B=A.bout(K),m=C.next(K);if(!(B.D>=0&&B.D<=1.1)||B.rounds<3||B.rounds>5)no('bout',JSON.stringify(B));
   const p=1/(1+Math.exp((m.q-me)*7)),x=r(),w=x<p?1:x<p+.02?0:-1,R=C.after(K,{w,ko:w&&r()<.4,rn:1+Math.floor(r()*3)},r);if(!(R.tp>=1&&R.tp<=9)||!R.head||R.news.some(t=>/undefined|NaN/.test(t)))no('result',JSON.stringify(R));if(K.belt&&!ch){ch=1;first+=K.n}me=Math.min(.95,me+grow)}
  if(!K.over)no('never ended',K.age);F+=K.n;W+=K.w;champ+=ch;def+=K.def;mx=Math.max(mx,K.won);best+=K.best<0?0:K.best||16}
 console.log(name.padEnd(6),`fights ${(F/N).toFixed(0)}, wins ${(W/N).toFixed(0)}, champion ${Math.round(100*champ/N)}%${champ?` (first belt after ${(first/champ).toFixed(0)} fights)`:''}, best rank on average ${(best/N).toFixed(1)}, most titles ${mx}`)}
console.log(bad?`${bad} PROBLEMS`:'careers OK');process.exit(bad?1:0);
