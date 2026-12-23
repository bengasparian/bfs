// What you have done with your player, as pages: every season in the book, totals, titles and awards (web/bfs_play.js and locker.js show it).
import * as S from './season.js';
import * as ME from './me.js';
const E=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const per=(v,g,d=1)=>g?(v/g).toFixed(d):'0';
// the numbers worth keeping in each sport: [heading, what it is from a season's totals]
const COL={ft:[['PTS',s=>per(s.pts||0,s.g)],['REB',s=>per(s.reb||0,s.g)],['AST',s=>per(s.ast||0,s.g)],['Twos',s=>s.deep||0],['Dunks',s=>s.dunks||0]],
 so:[['G',s=>s.goals||0],['A',s=>s.ast||0],['PTS',s=>(s.goals||0)+(s.ast||0)],['Shots',s=>s.shots||0],['Hits',s=>s.hits||0]],
 pk:[['Goals',s=>s.goals||0],['Assists',s=>s.ast||0],['Shots',s=>s.shots||0],['Tackles',s=>s.tkl||0],['Passes',s=>s.pas||0]],
 dr:[['Yards',s=>s.yds||0],['Per game',s=>per(s.yds||0,s.g,0)],['TD',s=>s.td||0],['INT',s=>s.int||0],['Sacks',s=>s.sacks||0]]};
const rec=(id,h)=>{const R=S.seasonRules(id);return R.draw?`${h.w}-${h.o||0}-${h.l}`:`${h.w}-${h.l}${R.ot?'-'+(h.o||0):''}`};
export const HASBOOK=id=>!!COL[id];
export function totals(id){const B=S.book(id),t={g:0};for(const h of B)for(const k in h.st||{})if(typeof h.st[k]==='number')t[k]=(t[k]||0)+h.st[k];return {n:B.length,titles:B.filter(h=>h.fin==='Champions').length,w:B.reduce((a,h)=>a+(h.w||0),0),l:B.reduce((a,h)=>a+(h.l||0)+(S.seasonRules(id).draw?0:h.o||0),0),aw:B.flatMap(h=>h.aw||[]),st:t,B}}
export function pageOf(id){if(!COL[id])return '';const T=totals(id),L=S.read(id),now=L&&!L.off&&L.st&&L.st.g?L:null;if(!T.n&&!now)return '<p class="mpnone">No seasons yet. Start one from the game\'s Season tab and every year you play is kept here.</p>';
 const aw=[...new Set(T.aw)].map(a=>{const n=T.aw.filter(x=>x===a).length;return `<span>${E(a)}${n>1?` ×${n}`:''}</span>`}).join('');
 const row=(h,live)=>`<tr${h.fin==='Champions'?' class="ch"':''}><td>${live?'Now':h.no}</td><td>${E(S.CLUBS[h.club??h.me??0].nick[id])}</td><td>${rec(id,h)}</td>${COL[id].map(([,f])=>`<td>${f(h.st||{})}</td>`).join('')}<td>${E(live?(L.po?'Playoffs':'Under way'):h.fin||'')}${(h.aw||[]).length?`<small>${h.aw.map(E).join(', ')}</small>`:''}</td></tr>`;
 const cur=now?{no:L.no,club:L.me,w:L.t[L.me].w,l:L.t[L.me].l,o:L.t[L.me].o,st:L.st}:null;
 return `<div class="mpsum"><div><b>${T.n}</b><small>seasons</small></div><div><b>${T.titles}</b><small>titles</small></div><div><b>${T.w}-${T.l}</b><small>record</small></div><div><b>${T.aw.filter(a=>a==='Most Valuable Player').length}</b><small>MVPs</small></div></div>${aw?`<p class="mpaw">${aw}</p>`:''}<div class="mptw"><table class="mpt"><thead><tr><th>Year</th><th>Club</th><th>Record</th>${COL[id].map(([n])=>`<th>${n}</th>`).join('')}<th>Finish</th></tr></thead><tbody>${cur?row(cur,true):''}${T.B.slice().reverse().map(h=>row(h)).join('')}</tbody>${T.n>1?`<tfoot><tr><td>All</td><td></td><td>${T.w}-${T.l}</td>${COL[id].map(([,f])=>`<td>${f(T.st)}</td>`).join('')}<td></td></tr></tfoot>`:''}</table></div>`}
// a fighter's record: wins, losses, draws, knockouts
export const fights=()=>{let r=null;try{r=JSON.parse(localStorage.getItem('bfsk_bx'))}catch(e){}const n=k=>Math.max(0,Math.floor(+(r&&r[k]))||0);return {w:n('w'),l:n('l'),d:n('d'),ko:n('ko')}};
export const addFight=(k,ko)=>{const r=fights();r[k]++;if(k==='w'&&ko)r.ko++;try{localStorage.setItem('bfsk_bx',JSON.stringify(r))}catch(e){}};
export function career(id){let c=null;try{c=JSON.parse(localStorage.getItem('bfs3d_'+id))}catch(e){}const b=c&&c.best&&typeof c.best==='object'?Object.values(c.best).filter(Number.isFinite):[];return {plays:Math.max(0,Math.floor(+(c&&c.plays))||0),best:b.length?Math.max(...b):null}}
// everything about one sport's player on one page
export function sheet(s){const X=ME.SPORTS[s];return X.games.map(g=>{const c=career(g),f=g==='bx'?fights():null;return `<section class="mpg"><h4>${E(ME.GAME[g][1])}</h4><p class="mpl">${[f&&(f.w+f.l+f.d)?`${f.w}-${f.l}${f.d?'-'+f.d:''}, ${f.ko} by knockout`:'',`${c.plays} game${c.plays===1?'':'s'} played`,c.best!=null?`best score ${c.best}`:''].filter(Boolean).join(' · ')}</p>${HASBOOK(g)?pageOf(g):''}</section>`}).join('')}
// the upgrades, with a button for each
export function skills(s){return ME.SPORTS[s].games.map(g=>{const L=ME.levels(g),tp=ME.points(g);return `<section class="mpg"><h4>${E(ME.GAME[g][1])}<em>${tp} training point${tp===1?'':'s'}</em></h4>${ME.UPS[g].map((u,i)=>{const l=L[i],c=ME.COST[l];return `<div class="m3u"><span><b>${E(u.n)}</b><small>${E(u.d)}</small></span><i class="m3pip" aria-label="Level ${l} of ${ME.MAXUP}">${Array.from({length:ME.MAXUP},(_,k)=>`<s class="${k<l?'on':''}"></s>`).join('')}</i><button type="button" data-train="${g}:${u.k}"${l>=ME.MAXUP||tp<c?' disabled':''}>${l>=ME.MAXUP?'Max':c+' TP'}</button></div>`}).join('')}</section>`}).join('')+'<p class="m3n">Training points come from your season or career, and a point for every single game you win. Upgrades do not count in single games or online, so the leaderboards stay fair.</p>'}
