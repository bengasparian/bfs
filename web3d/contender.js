// A boxing career, with no graphics (tests/career_sim.mjs plays out hundreds of them): you turn professional unranked at twenty, choose your
// next fight from the ones you are offered, climb a top fifteen that fights on without you, take the title and defend it until you retire.
// Every other man has a record, an age, a style and one hidden number, how good he is; the rankings only ever move because somebody won.
import {CLUBS} from './season.js';
const KEY='bfss_bx',PAST='bfsk_bxpast',cl=(x,a,b)=>Math.max(a,Math.min(b,x)),E=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ls={get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const LAST='Marlow Okafor Reyes Castellane Dufresne Petrovic Adeyemi Barros Calder Dragan Espinal Farrell Gaines Hollis Ivanko Jarrett Kovacs Lindqvist Mbeki Navarro Oduya Pryce Quintana Rourke Salcedo Tavares Ulrich Vasquez Whitlow Yarrow Zubiri Ackerman Bellamy Cordero Delacroix Eastman Fontaine Greaves Hightower Iglesias Johansen Kingsley Lachance Montrose Nakata Ostrander Pellegrin Ramsey Stanek Thibault Underhill Villar Wexler Abara Brannigan Cissokho Donnelly Estrada Ferrante Gutierrez Harlan'.split(' '),
 NICK=['The Hammer','Silk','Iron','Kid','The Professor','Lights Out','Smoke','The Mechanic','Stone','Quick','The Surgeon','Bull','Midnight','The Tailor','Thunder','Ice'];
const TRUNK=[['#b91c1c','#111827'],['#111827','#facc15'],['#047857','#f8fafc'],['#6d28d9','#f8fafc'],['#e2e8f0','#b91c1c'],['#ea580c','#111827'],['#0f766e','#fde68a'],['#1e293b','#e2e8f0'],['#be185d','#f8fafc'],['#a16207','#111827']],GL=['#b3121d','#15181d','#e8e8e4','#1e3a8a','#15803d'];
export const STYLE=['Boxer','Slugger','Swarmer','Counter puncher'],TOP=15,LEN=3;      // LEN: fights that make a year
const TH=n=>n+(['th','st','nd','rd'][n%100>10&&n%100<14?0:n%10]||'th');
/* a man: {id, n: name, k: nickname or '', s: style 0..3, q: how good he is 0..1, pk: the age he is best at, a: age, w l d ko, h: the city, t: skin, c, g} */
const man=(K,q,a,r)=>{const used=new Set(K.men.map(m=>m.n)),free=LAST.filter(n=>!used.has(n)),n=free[Math.floor(r()*free.length)]||'Smith',f=Math.max(1,Math.round((a-19)*2.6+r()*4)),w=Math.round(f*cl(.52+q*.42+(r()-.5)*.1,.3,1)),ko=Math.round(w*cl(.25+r()*.5,0,1));
 return {id:K.nid++,n,k:r()<.45?NICK[Math.floor(r()*NICK.length)]:'',s:Math.floor(r()*4),q:+q.toFixed(3),pk:26+Math.floor(r()*6),a,w,l:f-w,d:0,ko,h:CLUBS[Math.floor(r()*CLUBS.length)].city,t:Math.floor(r()*7),c:Math.floor(r()*TRUNK.length),g:Math.floor(r()*GL.length)}};
export const who=(K,id)=>K.men.find(m=>m.id===id);
export function create({lv=2,rnd=Math.random}={}){const K={v:1,lv,nid:1,men:[],champ:0,rk:[],age:20,w:0,l:0,d:0,ko:0,rank:0,belt:false,def:0,won:0,run:0,n:0,off:[],pick:0,log:[],over:false,best:0,note:''};
 const champ=man(K,.97,28,rnd);champ.l=Math.min(champ.l,1);K.men.push(champ);K.champ=champ.id;
 for(let i=0;i<TOP;i++){const m=man(K,cl(.90-i*.045+(rnd()-.5)*.03,.1,.95),21+Math.floor(rnd()*13),rnd);K.men.push(m);K.rk.push(m.id)}
 for(let i=0;i<9;i++)K.men.push(man(K,.04+rnd()*.16,19+Math.floor(rnd()*14),rnd));offers(K,rnd);return K}
export function read(){const K=ls.get(KEY);return K&&K.v===1&&Array.isArray(K.men)&&K.men.length>TOP&&Array.isArray(K.rk)&&K.rk.length===TOP?K:null}
export const write=K=>ls.set(KEY,K);
// how hard he is to beat: the level you chose moves everybody, his own class the rest
export const hard=(K,m)=>cl((K.lv-1)/4+(m.q-.58)*.52,0,1.1);
const place=(K,id)=>id===K.champ?0:K.rk.indexOf(id)+1||99;       // 0 the champion, 1..15 ranked, 99 not ranked
export const rankOf=place;
// the rankings with you in them: K.rk holds the other fifteen; you sit in front of the man at your number
export const table=K=>{const L=K.rk.map(id=>({id}));if(!K.belt&&K.rank)L.splice(K.rank-1,0,{me:1});return L.slice(0,TOP)};
// ---------------------------------------------------------------- who will fight you: somebody safe, somebody about level, and a step up if you have earned it
export function offers(K,r=Math.random){const last=K.log.length?K.log[K.log.length-1].id:0,L=[],add=(m,why)=>{if(m&&m.id!==last&&!L.some(x=>x.id===m.id))L.push({id:m.id,why})},un=K.men.filter(m=>place(K,m.id)===99&&m.a<41).sort((a,b)=>a.q-b.q),at=i=>who(K,K.rk[cl(i,0,TOP-1)]);K.pick=0;
 if(K.belt){for(let i=0;i<TOP&&L.length<3;i++)if(i===0||r()<.6)add(at(i),i===0?'The mandatory challenger':'A voluntary defense')}
 else if(!K.rank){add(un[Math.floor(r()*3)],'A safe one');add(un[3+Math.floor(r()*3)],'About your level');if(K.w>=2)add(at(TOP-1-Math.floor(r()*2)),'Win and you are ranked');else add(un[un.length-1],'A test')}
 else{const k=K.rank-1;if(K.rank<=3)add(who(K,K.champ),'For the title');add(at(k-1-Math.floor(r()*Math.min(3,Math.max(1,k)))),'A step up');if(k>0)add(at(k-1),'The man in front of you');add(at(k+1+Math.floor(r()*2)),'Keeps you busy');if(L.length<3)add(at(k+3),'Keeps you busy');L.splice(3)}
 if(!L.length)add(K.men.find(m=>m.id!==last&&m.id!==K.champ),'');K.off=L;return L}
export const next=K=>who(K,(K.off[K.pick]||K.off[0]).id);
export const rounds=(K,m)=>K.belt||m.id===K.champ?5:place(K,m.id)<=8||K.rank&&K.rank<=8?4:3;
// ---------------------------------------------------------------- the rest of the division between your fights
const win=(K,a,b,r)=>{const ko=r()<.35+.25*(a.q-b.q);a.w++;if(ko)a.ko++;b.l++;return ko};
function world(K,r,skip){const news=[],busy=new Set(skip);
 // the champion defends when you are not his next man; every so often he loses it
 if(!K.belt&&!busy.has(K.champ)&&K.n%2===0){const c=who(K,K.champ),i=[0,0,1,2].map(x=>x)[Math.floor(r()*4)],o=who(K,K.rk[i]);if(o&&!busy.has(o.id)){busy.add(c.id);busy.add(o.id);if(r()<1/(1+Math.exp((c.q-o.q)*9))){win(K,o,c,r);K.rk.splice(i,1);K.rk.unshift(c.id);K.champ=o.id;news.push(`${o.n} takes the title from ${c.n}.`)}else{const ko=win(K,c,o,r);if(i<TOP-1){K.rk.splice(i,1);K.rk.splice(i+1,0,o.id)}news.push(`${c.n} keeps the title${ko?' by knockout':''} against ${o.n}.`)}}}
 for(let i=TOP-1;i>0;i--){const a=who(K,K.rk[i]),b=who(K,K.rk[i-1]);if(busy.has(a.id)||busy.has(b.id)||r()>.34)continue;busy.add(a.id);busy.add(b.id);if(r()<1/(1+Math.exp((b.q-a.q)*9))){win(K,a,b,r);K.rk[i]=b.id;K.rk[i-1]=a.id;if(i<4)news.push(`${a.n} beats ${b.n} and moves to ${TH(i)}.`)}else win(K,b,a,r)}
 // somebody from outside earns the last place now and then
 const un=K.men.filter(m=>place(K,m.id)===99&&!busy.has(m.id)).sort((a,b)=>b.q-a.q)[0],lo=who(K,K.rk[TOP-1]);if(un&&!busy.has(lo.id)&&un.q>lo.q&&r()<.5){win(K,un,lo,r);K.rk[TOP-1]=un.id}
 return news}
// a year goes by: the young get better, the old slow down, and the ones who are done make room for new men
function birthday(K,r){const news=[];K.age++;for(const m of K.men.slice()){m.a++;const d=m.a<=m.pk?.022*(1-m.q)*2.2:m.a>m.pk+4?-.030-.008*(m.a-m.pk-4):0;m.q=+cl(m.q+d+(r()-.5)*.02,.02,.99).toFixed(3);
  if(m.a>=40||m.a>=36&&m.q<.3&&r()<.5){const p=place(K,m.id);if(p===0){const n=K.rk.shift();K.champ=n;news.push(`${m.n} retires as champion. ${who(K,n).n} is given the belt.`)}else if(p<99){K.rk.splice(p-1,1);if(p<=5)news.push(`${m.n} retires at ${m.a}.`)}K.men.splice(K.men.indexOf(m),1);
   const y=man(K,.10+r()*.34,19+Math.floor(r()*4),r);K.men.push(y)}}
 while(K.rk.length<TOP){const f=K.men.filter(m=>place(K,m.id)===99).sort((a,b)=>b.q-a.q)[0];K.rk.push(f.id)}return news}
/* what a fight does. res: {w: 1 won, 0 drew, -1 lost, how, ko, rn}. Gives back {tp, head, rec, news, belt, over} */
export function after(K,res,r=Math.random){const m=next(K),p=place(K,m.id),title=K.belt||p===0,was=K.belt?0:K.rank,news=[];let tp=res.w>0?2:1,belt=false;K.n++;K.log.push({id:m.id,n:m.n,r:p,w:res.w,ko:!!res.ko,rn:res.rn,t:title?1:0,a:K.age});if(K.log.length>90)K.log.shift();
 if(res.w>0){K.w++;K.run++;m.l++;if(res.ko){K.ko++;tp++}
  if(K.belt){K.def++;tp+=3;news.push(`Defense number ${K.def}. The belt stays with you.`)}
  else if(p===0){K.belt=belt=true;K.won++;K.def=0;tp+=6;K.rank=0;K.rk.unshift(m.id);K.champ=0;while(K.rk.length>TOP)K.rk.pop();news.push('You are the champion of the world.')}
  else if(p<99){if(!K.rank||p<K.rank){K.rank=p;tp++;news.push(was?`Up from ${TH(was)} to ${TH(p)} in the rankings.`:`You are ranked: ${TH(p)}.`)}else news.push(`Still ${TH(K.rank)} in the rankings.`)}
  else if(!K.rank&&K.run>=4){K.rank=TOP;news.push(`Four wins in a row. You come into the rankings at ${TH(TOP)}.`)}}
 else if(res.w===0){K.d++;m.d++;if(K.belt)news.push('A draw. The champion keeps the belt, and that is you.')}
 else{K.l++;K.run=0;m.w++;if(res.ko)m.ko++;
  if(K.belt){K.belt=false;K.champ=m.id;const i=K.rk.indexOf(m.id);if(i>=0)K.rk.splice(i,1);K.rank=1;news.push(`${m.n} takes your belt. You are the first contender, so you can have him again.`);while(K.rk.length<TOP)K.rk.push(K.men.filter(x=>place(K,x.id)===99).sort((a,b)=>b.q-a.q)[0].id)}
  else if(K.rank){const drop=p<K.rank?1:3;K.rank+=drop;if(K.rank>TOP){K.rank=0;news.push('That costs you your place in the rankings.')}else news.push(`Down to ${TH(K.rank)} in the rankings.`)}}
 K.best=K.belt?-1:K.best<0?-1:K.rank?(K.best?Math.min(K.best,K.rank):K.rank):K.best;
 news.push(...world(K,r,[m.id]).slice(0,2));if(K.n%LEN===0){news.push(...birthday(K,r).slice(0,2));if(K.age>=35&&K.age<40)news.push(`You turn ${K.age}.`)}
 if(K.age>=40){retire(K);news.push('Forty is the end of the road. Your career is in the book.')}else offers(K,r);
 return {tp,head:belt?'World champion':res.w>0?'Win':res.w===0?'Draw':'Loss',rec:record(K),news:news.slice(0,4),belt,over:K.over}}
export const record=K=>`${K.w}-${K.l}${K.d?'-'+K.d:''}, ${K.ko} by knockout`;
export function retire(K){if(K.over)return;K.over=true;const P=ls.get(PAST),L=Array.isArray(P)?P:[];L.push({w:K.w,l:K.l,d:K.d,ko:K.ko,won:K.won,def:K.def,best:K.best,a:K.age,lv:K.lv});ls.set(PAST,L.slice(-20))}
export const past=()=>{const P=ls.get(PAST);return Array.isArray(P)?P.filter(x=>x&&Number.isFinite(x.w)):[]};
export const standing=K=>K.belt?'World champion':K.rank?`Ranked ${TH(K.rank)}`:'Unranked';
// ---------------------------------------------------------------- what modes.js asks for
const rc=m=>`${m.w}-${m.l}${m.d?'-'+m.d:''}, ${m.ko} KO`,cls=m=>m.q>.85?'World class':m.q>.65?'A real contender':m.q>.42?'A solid professional':m.q>.2?'Still learning':'A beginner';
export const CAREER=(up)=>({d:'Turn professional and work your way up. Pick your next fight, climb the top fifteen, take the belt and keep it.',
 how:['You start unranked at twenty. Before every fight you choose from up to three men; the better they are, the further a win moves you.','Beat a ranked man and you take his place. Four wins in a row get you into the rankings too. Third or better, and the champion will fight you.','Three rounds at the bottom, four among the leaders, five for the title. Three fights make a year, and nobody boxes past forty.','Every fight pays training points, more for a knockout, a climb or a belt. They buy upgrades that count in your career.'],
 load:read,create({lv}){const K=create({lv});write(K);return K},
 bout(K){const m=next(K);return {D:hard(K,m),foe:{n:m.n,c:TRUNK[m.c%TRUNK.length],g:GL[m.g%GL.length],s:m.s,tone:m.t,seed:m.id*37+m.n.length},rounds:rounds(K,m),label:K.belt?`Title defense ${K.def+1}`:m.id===K.champ?'For the title':`Fight ${K.n+1}`,title:K.belt||m.id===K.champ}},
 result(K,res){const R=after(K,res);write(K);return R},
 ranks(K){const C=K.belt?null:who(K,K.champ);return `<table class="m3tb"><thead><tr><th></th><th>The division</th><th>Record</th><th>Age</th></tr></thead><tbody><tr class="${K.belt?'me':''} cut"><td>C</td><td>${K.belt?'You':E(C.n)}</td><td>${K.belt?`${K.w}-${K.l}${K.d?'-'+K.d:''}`:`${C.w}-${C.l}${C.d?'-'+C.d:''}`}</td><td>${K.belt?K.age:C.a}</td></tr>${table(K).map((x,i)=>{const m=x.me?null:who(K,x.id);return `<tr class="${x.me?'me':''}"><td>${i+1}</td><td>${x.me?'You':E(m.n)}</td><td>${x.me?`${K.w}-${K.l}${K.d?'-'+K.d:''}`:`${m.w}-${m.l}${m.d?'-'+m.d:''}`}</td><td>${x.me?K.age:m.a}</td></tr>`}).join('')}</tbody></table>`},
 intro:()=>`<div class="m3vs"><small>Age twenty, no fights</small><h4>Your first professional contract</h4><p>The level sets how good the whole division is. You cannot change it later in the same career.</p></div>`,
 page(K){if(K.over)return `<div class="m3vs"><small>Retired at ${K.age}</small><h4>${record(K)}</h4><p>${K.won?`You won the title ${K.won===1?'once':K.won+' times'}.`:K.best>0?`You got as high as ${TH(K.best)}.`:'The rankings never had your name in them.'}</p></div>${this.ranks(K)}`;
  return `<div class="m3vs"><small>Age ${K.age} · ${standing(K)}</small><h4>${K.n?record(K):'No fights yet'}</h4></div><p class="crh">Choose your next fight</p><div class="crs" role="radiogroup" aria-label="Next fight">${K.off.map((o,i)=>{const m=who(K,o.id),p=place(K,m.id);return `<button type="button" role="radio" aria-checked="${i===K.pick}" class="${i===K.pick?'on':''}" data-cr="pick" data-i="${i}"><em>${p===0?'Champion':p<99?`No. ${p}`:'Unranked'}</em><b>${E(m.n)}${m.k?` <i>"${E(m.k)}"</i>`:''}</b><span>${rc(m)} · ${m.a} · ${E(m.h)}</span><span>${STYLE[m.s]}. ${cls(m)}.</span><small>${E(o.why)} · ${rounds(K,m)} rounds</small></button>`}).join('')}</div>${this.ranks(K)}${K.log.length?`<details class="crl"><summary>Your fights</summary><ol>${K.log.slice(-12).reverse().map(f=>`<li><b class="${f.w>0?'w':f.w<0?'l':''}">${f.w>0?'W':f.w<0?'L':'D'}</b>${E(f.n)}${f.t?' (title)':''}<span>${f.ko?`KO ${f.rn}`:'Decision'}</span></li>`).join('')}</ol></details>`:''}${K.age>=30?`<button type="button" class="m3b m3w" data-cr="retire">${K.sure?'Tap again to hang up the gloves':'Retire'}</button>`:''}`},
 label:K=>K.over?'Start a new career':`Fight ${next(K).n}`,
 go(K){if(K.over){write(create({lv:K.lv}));return ''}return 'play'},
 act(K,D){if(D.cr==='pick'){K.pick=cl(+D.i||0,0,K.off.length-1);K.sure=0}else if(D.cr==='retire'){if(K.sure){retire(K);K.sure=0}else K.sure=1}write(K)},
 note(){const K=read();return K?(K.over?'Retired':standing(K)):'New'}});
