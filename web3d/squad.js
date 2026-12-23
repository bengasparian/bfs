// From a club's list (club.js) to the men who play: who starts beside you, who starts for them, and what their ratings do in each game.
import * as F from './club.js';
import {read,label,levels} from './me.js';
const row=m=>({n:m.n,no:m.no,a:m.a,h:m.h,m});
// basketball: you from what you have trained, the best two of your club, the best three of theirs. Nobody wears your number
export function trioOf(L,opp){const [rel,range,touch]=levels('ft'),me=read('basketball'),you={n:label('basketball',me)||'YOU',no:me.num,a:{sho:62+rel*4+range*2,fin:62+touch*5,def:64+range*3,spd:67+range*3},h:0};
 const b=F.lineup(L,L.me).map(x=>x.m).filter(Boolean).map(row),their=F.lineup(L,opp).map(x=>x.m).filter(Boolean).map(row);for(const T of [[you,...b],their]){const s=new Set();for(const m of T){while(s.has(m.no))m.no=(m.no+11)%55;s.add(m.no)}}return {a:[you,...b],b:their}}
