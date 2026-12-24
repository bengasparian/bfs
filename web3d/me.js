// Your player: one for each sport, with your name, number, colours, face, build and gear, plus the upgrades that make him better. Kept on
// this device. The look never changes how he plays; the upgrades do (in the seasons and the boxing career; never in a single game or online).
// No graphics in here: core.js turns look() into a body, locker.js is the page where you make him, bfs_play.js shows him on the site.
const cl=(x,a,b)=>Math.max(a,Math.min(b,x)),ls={get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
export const MAXUP=5,COST=[2,3,4,5,6];
// what training points buy, game by game. All of it is his own skill: team-mates come from the draft and the market
export const UPS={
 ft:[{k:'rel',n:'Release',d:'A wider green on the shot meter.'},{k:'range',n:'Range',d:'Your aim drifts less as you rise, most of all from deep.'},{k:'touch',n:'Touch',d:'Shots that catch the rim roll in more often.'}],
 dr:[{k:'arm',n:'Arm',d:'The ball gets there faster and goes further.'},{k:'hands',n:'Accuracy',d:'A catchable ball: receivers win more of the tight ones.'},{k:'line',n:'Pocket sense',d:'You feel the rush coming, so you get longer to throw.'},{k:'legs',n:'Legs',d:'Jukes come back sooner and it takes longer to drag you down.'}],
 so:[{k:'shot',n:'Shot speed',d:'The puck gets there sooner.'},{k:'hands',n:'Soft hands',d:'A wider green on the wind-up, and you can shoot while you are still turning.'},{k:'edge',n:'Edges',d:'You cut across the ice faster, so your dekes pull him further.'}],
 pk:[{k:'pow',n:'Shot power',d:'The ball gets there sooner, so the keeper has less time.'},{k:'plc',n:'Placement',d:'A wider green on the strike meter.'},{k:'pace',n:'Pace',d:'A quicker top speed and a tighter touch on the ball.'}],
 bx:[{k:'pw',n:'Power',d:'Heavier hands'},{k:'sp',n:'Hand speed',d:'Quicker punches and feet'},{k:'chin',n:'Chin',d:'Takes a better shot'},{k:'eng',n:'Engine',d:'More breath, and it comes back sooner'}]};
export const GAME={ft:['hoops','BFS Basketball'],dr:['football','BFS Football'],so:['hockey','BFS Hockey'],pk:['soccer','BFS Soccer'],bx:['boxing','BFS Boxing']};
/* the sports: games he plays in, how tall they run (metres), what he is called, and the gear you can change (key: [label, [[value, name], ...]]) */
const W='#f1f3f5',K='#15171b',SHOE=[[W,'White'],[K,'Black'],['#dc2626','Red'],['#2563eb','Blue'],['#facc15','Yellow'],['#22c55e','Green'],['#f97316','Orange'],['#ec4899','Pink']],ON=[[0,'Off'],[1,'On']];
export const SPORTS={
 basketball:{n:'Basketball',games:['ft'],h:[1.83,2.10,1.96],role:'Guard',gear:{shoe:['Shoes',SHOE],band:['Wristband',[[0,'None'],[W,'White'],[K,'Black'],['team','Team color']]]}},
 football:{n:'Football',games:['dr'],h:[1.80,2.00,1.90],role:'Quarterback',gear:{shoe:['Cleats',SHOE],mask:['Face mask',[['#aeb4bb','Steel'],[W,'White'],[K,'Black'],['team','Team color']]]}},
 hockey:{n:'Hockey',games:['so'],h:[1.75,1.98,1.85],role:'Center',gear:{tape:['Stick tape',[[K,'Black'],[W,'White'],['#facc15','Yellow'],['#ec4899','Pink']]]}},
 soccer:{n:'Soccer',games:['pk'],h:[1.70,1.93,1.80],role:'Striker',gear:{shoe:['Boots',SHOE]}},
 baseball:{n:'Baseball',games:[],h:[1.75,1.98,1.86],role:'Slugger',gear:{shoe:['Cleats',SHOE],grip:['Batting gloves',[[K,'Black'],[W,'White'],['team','Team color'],['#dc2626','Red']]]}},
 boxing:{n:'Boxing',games:['bx'],h:[1.75,1.87,1.81],role:'Fighter',gear:{glove:['Gloves',[['#1e3a8a','Navy'],['#b3121d','Red'],[K,'Black'],['#d4a017','Gold'],['#15803d','Green'],['#7c3aed','Purple'],['#e5e7eb','White']]],shoe:['Boots',SHOE]}}};
export const OF=Object.fromEntries(Object.entries(SPORTS).flatMap(([s,x])=>x.games.map(g=>[g,s])));
export const COLORS=[['#1d4ed8','#f8fafc','Blue'],['#b91c1c','#f8fafc','Red'],['#166534','#fef9c3','Green'],['#111827','#facc15','Black and gold'],['#7c3aed','#f5f3ff','Purple'],['#ea580c','#fef3c7','Orange'],['#0f766e','#fde68a','Teal'],['#f1f5f9','#1d4ed8','White']];
export const BUILD=[['Lean',{muscle:.35,weight:0,neck:.2,limb:.05}],['Athletic',{muscle:.6,weight:.03,neck:.45,limb:.12}],['Strong',{muscle:.95,weight:.08,neck:.8,limb:.3}],['Heavy',{muscle:.7,weight:.42,neck:.9,limb:.4}]];
export const HAIR=['Shaved','Buzz cut','Fade','Short and messy','Afro','Locs','Crop','Swept','Cornrows','Curls'],HCOL=[['#0d0a08','Black'],['#24170e','Dark brown'],['#4a3018','Brown'],['#8a5a2b','Light brown'],['#c79a55','Blond'],['#7a2e14','Red']],BEARD=['Clean','Stubble','Full beard'],FACES=14;
const NUM={basketball:30,football:12,hockey:19,soccer:10,baseball:24,boxing:0};
export const fresh=s=>({v:1,n:'',num:NUM[s],tone:2,hair:2,hc:0,beard:1,face:1,build:1,h:SPORTS[s].h[2],c:0,g:{}});
export function read(s){const d=fresh(s),m=ls.get('bfsme_'+s);if(!m||typeof m!=='object')return d;const i=(k,n)=>Number.isInteger(m[k])&&m[k]>=0&&m[k]<n?m[k]:d[k];
 return {v:1,n:String(m.n||'').replace(/[^\p{L}\p{N} .'-]/gu,'').slice(0,14),num:i('num',100),tone:i('tone',7),hair:i('hair',9),hc:i('hc',6),beard:i('beard',3),face:i('face',FACES),build:i('build',4),h:+cl(+m.h||d.h,SPORTS[s].h[0],SPORTS[s].h[1]).toFixed(3),c:i('c',COLORS.length),g:Object.fromEntries(Object.entries(SPORTS[s].gear).filter(([k,[,L]])=>m.g&&L.some(([v])=>v===m.g[k])).map(([k])=>[k,m.g[k]])),own:true}}
export const write=(s,m)=>ls.set('bfsme_'+s,{...m,own:undefined});
export const made=s=>!!ls.get('bfsme_'+s);
export const name=s=>read(s).n;
export const feet=h=>{const i=Math.round(h*39.37);return `${Math.floor(i/12)}'${i%12}"`};
// what core.js needs to build him: the body and everything that is his choice. c1, c2: the shirt he is wearing today
export function look(s,m=read(s),c1,c2){const c=COLORS[m.c];c1=c1||c[0];c2=c2||c[1];const g=k=>{const v=m.g[k]??SPORTS[s].gear[k]?.[1][0][0];return v==='team'?c1:v};const o={tone:m.tone,tall:+(m.h/1.80).toFixed(3),...BUILD[m.build][1],me:{hair:m.hair,hc:HCOL[m.hc][0],beard:[.04,.42,.95][m.beard],face:m.face,shoe:g('shoe'),band:g('band'),mask:g('mask'),grip:g('grip'),tape:g('tape')}};if(s==='boxing')o.glove=g('glove');return o}
export const colors=(s,m=read(s))=>COLORS[m.c];
export const label=(s,m=read(s))=>(m.n||'').toUpperCase();
// how good he is, out of 99, from what you have trained
// upgrades that no longer exist are paid back once: goalkeeping (soccer) in soccer points, the old kicking game's in football points and the
// old home run game's in coins for the baseball club
const paid=n=>{let s=0;for(let i=0;i<cl(Math.floor(+n)||0,0,MAXUP);i++)s+=COST[i];return s};
export function settleOld(){try{const add=(id,n)=>{if(n>0){const p=ls.get('bfsm_'+id)||{};p.tp=cl(Math.floor(+p.tp)||0,0,9999)+n;ls.set('bfsm_'+id,p)}};
 const k=ls.get('bfsm_pk');if(k&&k.up&&k.up.glv!=null){const n=paid(k.up.glv);delete k.up.glv;ls.set('bfsm_pk',k);add('pk',n)}
 for(const [o,to] of [['fg','dr'],['hr','bb']]){const p=ls.get('bfsm_'+o);if(!p)continue;const n=(Math.floor(+p.tp)||0)+Object.values(p.up||{}).reduce((s,x)=>s+paid(x),0);if(to==='dr')add('dr',n);else{const c=ls.get('bfs_ball');if(!c||typeof c!=='object'||!Number.isFinite(c.coins))continue;c.coins+=n*40;ls.set('bfs_ball',c)}localStorage.removeItem('bfsm_'+o);localStorage.removeItem('bfs3d_'+o)}}catch(e){}}
settleOld();
export const levels=id=>{const p=ls.get('bfsm_'+id),u=p&&p.up&&typeof p.up==='object'?p.up:{};return UPS[id].map(x=>cl(Math.floor(+u[x.k])||0,0,MAXUP))};
export const rating=id=>{const L=levels(id);return Math.round(64+30*L.reduce((a,b)=>a+b,0)/(L.length*MAXUP))};
export const points=id=>{const p=ls.get('bfsm_'+id);return cl(Math.floor(+(p&&p.tp))||0,0,9999)};
export function train(id,k){const p=ls.get('bfsm_'+id)||{};p.up=p.up&&typeof p.up==='object'?p.up:{};const l=cl(Math.floor(+p.up[k])||0,0,MAXUP);if(!UPS[id].some(u=>u.k===k)||l>=MAXUP||points(id)<COST[l])return false;p.tp=points(id)-COST[l];p.up[k]=l+1;ls.set('bfsm_'+id,p);return true}
