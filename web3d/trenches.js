// The line of scrimmage: one man trying to get past another who is trying to stay in front of him. No clocks and no dice decide it. A block holds for
// as long as the blocker keeps his body between his man and the ball, and it is lost at the moment the rusher's shoulder is past him.
//   Push:   both drive with their legs. What moves is the two of them together, by the difference of their force over their weight.
//   Side:   the rusher goes for an edge as quickly as he can move sideways; the blocker mirrors him, a beat late, because he has to see it first.
//   Hands:  hands on the chest slow a man down. The grip tires over the seconds, and a good hand move (swim, rip, chop) knocks some of it off.
// What each rusher tries, and in which order, is chosen before the snap the way a coverage is. Everything after that follows from who they are.
// lat: how far to the side of his blocker the rusher is, in yards, seen along the line from him to where he wants to go. Tuned against real football:
// a blocker holds up for two and a half seconds about nine times in ten, a whole line together about six times in ten (tests/line_sim.mjs).
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// force of the legs per kilo, quickness sideways, hands
const MAN={OL:[1,.80,1],DL:[1,.86,1],TE:[.90,.86,.84],LB:[.88,1.08,.86],RB:[.86,1.04,.74],WR:[.80,1.10,.66],CB:[.80,1.16,.70],S:[.84,1.08,.76],QB:[.7,.9,.4]};
// the ends are the quick ones, the tackles the strong ones; the left tackle has the best feet on the line
const OWN={D1:[.94,1.17,1.05],D4:[.94,1.14,1.02],D2:[1.10,1.02,1.03],D3:[1.08,1.05,1.01],LT:[1,1.12,1.05],RT:[1.03,1.03,1],LG:[1.05,.98,1],RG:[1.03,1.01,1],C:[1,1.02,1.04]};
export const stats=(p,P)=>{const m=MAN[p.pos],o=OWN[p.k]||[1,1,1],D=Math.min(1.15,P.D),lv=p.s==='D'?1+(D-.5)*.012:1+(P.up.line||0)*.022;return {f:m[0]*o[0]*lv,q:m[1]*o[1]*lv,h:m[2]*o[2]*lv}};
export const WIN=.60,SEE=.194;      // past his shoulder (yards); how late a blocker sees which way it goes (seconds)
// what he means to try: a list of [when, what, which side]
export function plan(d,P,rnd){const end=d.k==='D1'||d.k==='D4',out=Math.sign(d.x-P.bx)||1,r=rnd(),t0=.55+.35*rnd(),L=[];
 const side=end?(r<.68?out:-out):(rnd()<.5?1:-1),kind=end?(r<.5?'speed':r<.68?'rip':r<.84?'swim':'bull'):(r<.46?'bull':r<.74?'swim':'rip');
 L.push([kind==='speed'?.15:t0,kind,side]);L.push([t0+1.05+.5*rnd(),rnd()<.5?'swim':'rip',rnd()<.7?-side:side]);L.push([t0+2.3+.6*rnd(),rnd()<.4?'bull':'rip',side]);return L}
export function engage(p,d,P,lat=0){const a=stats(p,P),b=stats(d,P);d.e={by:p.k,t:0,lat,vl:0,vp:0,grip:.35,a,b,side:0,kind:'',i:0,see:[],hit:0};return d.e}
// one step. help: the weight of a second blocker on him, on side hs; want: a side he goes to whatever he had planned. Gives back true when he is past
export function contest(d,dt,o){const e=d.e,{ma,mb,run=0,help=0,hs=0,want=0}=o;e.t+=dt;const tired=Math.exp(-Math.max(0,e.t-1.2)/8);
 // the hands
 e.grip+=((run?.80:.88)*e.a.h*tired-e.grip)*Math.min(1,dt*(e.hit>0?1.2:4.5));if(e.hit>0)e.hit-=dt;
 const L=d.plan||[];while(e.i<L.length&&e.t>=L[e.i][0]){e.kind=L[e.i][1];e.side=L[e.i][2]*(e.sg||1);if(e.kind==='swim'||e.kind==='rip'){e.grip*=1-.569*e.b.h;e.hit=.34}e.i++}
 const side=want||e.side,bull=!want&&e.kind==='bull',hold=clamp(1-.581*e.grip,.08,1);
 // the rusher to his side, the blocker after him with what he saw a moment ago
 e.see.push([e.t,e.lat,e.vl]);while(e.see.length>2&&e.see[1][0]<e.t-SEE)e.see.shift();const s=e.see[0];
 const aR=side*(bull?1.6:9.86)*e.b.q*hold,aB=clamp(26*s[1]+7.5*s[2],-9.545*e.a.q,9.545*e.a.q);
 e.vl+=(aR-aB)*dt;e.vl*=1-Math.min(.9,2.2*dt);const m=3.356*e.b.q;e.vl=clamp(e.vl,-m,m);e.lat+=e.vl*dt;
 if(help&&e.lat*hs>.16){e.lat=.16*hs;if(e.vl*hs>0)e.vl=0}      // there is another man standing there
 // the push: force over weight, less for whoever is off to one side of the other
 const lev=1-.55*Math.min(1,Math.abs(e.lat)/WIN),Fr=e.b.f*mb*(bull?1.10:want?.9:.84),Fb=e.a.f*ma*(run?1.13:.90)*lev+help*.62,acc=(Fr-Fb)/(ma+mb)*9.4;
 e.vp+=(acc-e.vp*2.6)*dt;return Math.abs(e.lat)>WIN}
