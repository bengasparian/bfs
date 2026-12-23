// From a club's list (club.js) to the men who play: who starts beside you, who starts for them, and what their ratings do in each game.
// The difficulty and the strength of their club are already in the level the game runs at. What is added here is what is particular to the
// men: your own club against an ordinary one (66), and each of theirs against his own club, so nothing counts twice.
import * as F from './club.js';
import {read,label,levels} from './me.js';
const cl=(x,a,b)=>Math.max(a,Math.min(b,x)),PAR=66,avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:PAR;
const row=m=>({n:m.n,no:m.no,a:m.a,h:m.h,m});
const numbers=(T,top)=>{const s=new Set();for(const m of T){while(s.has(m.no))m.no=m.no%top+1;s.add(m.no)}return T};
// basketball: you from what you have trained, the best two of your club, the best three of theirs. Nobody wears your number
export function trioOf(L,opp){const [rel,range,touch]=L.fair?[0,0,0]:levels('ft'),me=read('basketball'),you={n:label('basketball',me)||'YOU',no:me.num,a:{sho:62+rel*4+range*2,fin:62+touch*5,def:64+range*3,spd:67+range*3},h:0};
 const b=F.lineup(L,L.me).map(x=>x.m).filter(Boolean).map(row),their=F.lineup(L,opp).map(x=>x.m).filter(Boolean).map(row);return {a:numbers([you,...b],55),b:numbers(their,55)}}
// hockey: you, your best forward and defenseman, and your goalie; two forwards, a defenseman and a goalie for them.
// lv: how much better or worse than the level he plays, sp: his skating
export function iceOf(L,opp){const me=read('hockey'),ice=(m,ref)=>({...row(m),lv:cl((avg([m.a.sho,m.a.pas,m.a.chk])-ref)/60,-.25,.25),sp:cl(1+(m.a.spd-ref)*.0016,.95,1.05)}),gl=(m,ref)=>({...row(m),lv:cl((F.ov('so',m)-ref)/55,-.3,.3)});
 const side=i=>{const l=F.lineup(L,i).map(x=>x.m).filter(Boolean),o=l.map(m=>F.ov('so',m)),ref=i===L.me?PAR:avg(o),sk=l.filter(m=>m.pos!=='G').sort((a,b)=>(a.pos==='D')-(b.pos==='D')).map(m=>ice(m,ref)),g=l.find(m=>m.pos==='G');return {sk,g:g?gl(g,ref):{n:'Backup',no:35,a:{},lv:-.3,m:{t:2,f:5,h:0,no:35}}}};
 const A=side(L.me),B=side(opp),you={n:label('hockey',me)||'YOU',no:me.num,lv:0,sp:1};return {a:numbers([you,...A.sk.slice(0,2),A.g],98),b:numbers([...B.sk.slice(0,3),B.g],98)}}
// soccer five a side: you up front, two midfielders, a defender and the keeper. q: how each thing he does compares, about -.3 to .3
export function fiveOf(L,opp){const me=read('soccer'),side=i=>{const l=F.lineup(L,i).map(x=>x.m).filter(Boolean),ref=i===L.me?PAR:avg(l.map(m=>F.ov('pk',m)));const o='MDFG',one=m=>{const g=k=>m.a[k]==null?-.06:cl((m.a[k]-ref)/55,-.32,.32);return {...row(m),lv:cl((F.ov('pk',m)-ref)/60,-.25,.25),sp:m.a.spd?cl(1+(m.a.spd-ref)*.0018,.94,1.06):1,q:{sho:g('sho'),pas:g('pas'),drb:g('drb'),tkl:g('tkl')}}};return l.sort((a,b)=>o.indexOf(a.pos)-o.indexOf(b.pos)).map(one)};
 const spare={n:'Reserve',no:40,a:{},h:0,lv:-.25,sp:.97,q:{sho:-.2,pas:-.2,drb:-.2,tkl:-.2},m:{t:2,f:5,h:0,no:40}},pick=(T,p,k)=>{const j=T.findIndex(m=>m.m.pos===p);return j<0?{...spare}:T.splice(j,1)[0]};const [pow,plc,pace]=L.fair?[0,0,0]:levels('pk');
 const A=side(L.me),B=side(opp),you={n:label('soccer',me)||'YOU',no:me.num,lv:0,sp:1+pace*.008,q:{sho:plc*.03,pas:plc*.02,drb:pace*.02,tkl:0},pow};
 return {a:numbers([you,pick(A,'M'),pick(A,'M'),pick(A,'D'),pick(A,'G')],98),b:numbers([pick(B,'F'),pick(B,'M'),pick(B,'M'),pick(B,'D'),pick(B,'G')],98)}}
// football: who lines up where, for both clubs, and what that is worth
const pos=(L,i,k,n=1)=>F.at(L,i,k).slice(0,n);
export function elevenOf(L,opp){const me=read('football'),one=(i,mine)=>{const w=pos(L,i,'WR',2),q={B:pos(L,i,'RB')[0],X:w[0],Z:w[1],Y:pos(L,i,'TE')[0],LT:pos(L,i,'OL')[0],D1:pos(L,i,'DL')[0],M:pos(L,i,'LB')[0],CX:pos(L,i,'CB')[0],FS:pos(L,i,'S')[0]};if(!mine)q.QB=pos(L,i,'QB')[0];
  const k=pos(L,i,'K')[0],r=(m,f)=>m?m.a[f]:52,ref=mine?PAR:avg(Object.values(q).filter(Boolean).map(m=>F.ov('dr',m))),d=(x,s,a,b)=>cl((x-ref)/s,a,b);
  const sp=(m,x)=>m?cl(1+(x-ref)*.0018,.95,1.055):1;
  return {men:q,k,up:{line:d(q.LT?F.ov('dr',q.LT):52,9,-1.2,2.4),hands:d(avg([r(q.X,'hnd'),r(q.Z,'hnd'),r(q.Y,'hnd')]),9,-1.2,2.2),legs:d(avg([r(q.B,'pow'),r(q.B,'spd')]),12,-1,1.5)},
   // what the defense is worth as a whole, for the other side's difficulty
   def:d(avg([q.D1,q.M,q.CX,q.FS].map(m=>m?F.ov('dr',m):52)),75,-.2,.24),kick:cl(1+(k?F.ov('dr',k)-PAR:-14)*.009,.8,1.25),
   spd:{B:sp(q.B,r(q.B,'spd')),X:sp(q.X,r(q.X,'spd')),Z:sp(q.Z,r(q.Z,'spd')),D1:sp(q.D1,r(q.D1,'rsh')),M:sp(q.M,r(q.M,'tkl')),CX:sp(q.CX,r(q.CX,'spd')),CZ:sp(q.CX,r(q.CX,'spd')),FS:sp(q.FS,r(q.FS,'cov'))}}};
 const a=one(L.me,true),b=one(opp,false);a.men.QB={n:label('football',me)||'You',no:me.num,you:1};return [a,b]}
// a man's surname for the tags and the calls
export const last=m=>m?m.n.split(' ').pop():'';
