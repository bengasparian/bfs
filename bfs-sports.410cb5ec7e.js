/* BFS charts: small SVG charts for stories and pages (line, bars, scatter, dumbbell, odds, versus, fight, range, calibration,
   correlation bars, percentiles, spark, waterfall, box plots, heatmaps). Charts are drawn narrower on phones so their text stays readable.
   Every chart is drawn from numbers computed by the data job; nothing here changes a number, it only draws it. */
const BFSC=(()=>{
let W=640,SM=false;const F='var(--cond, system-ui)';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dark=()=>{const t=document.documentElement.dataset.theme;return t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches};
function lum(h){h=String(h||'888888').replace('#','');if(h.length===3)h=h.split('').map(x=>x+x).join('');const n=parseInt(h,16);if(isNaN(n))return .5;const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(n>>16&255)+.7152*f(n>>8&255)+.0722*f(n&255)}
// a team colour that shows up on the current background
function vis(c,alt){c=c&&c!=='#'?(c[0]==='#'?c:'#'+c):'#888888';const L=lum(c);if(dark()&&L<.06)return alt&&lum(alt)>=.06?(alt[0]==='#'?alt:'#'+alt):'#9aa4b2';if(!dark()&&L>.75)return alt&&lum(alt)<=.75?(alt[0]==='#'?alt:'#'+alt):'#5b6472';return c}
// rounding half away from zero (the data job rounds the same way, so a chart, a table and a story always show the same digits)
const rnd=(v,d=1)=>{const k=Math.pow(10,d);return Math.sign(v)*Math.round(Math.abs(v)*k+1e-9)/k};
const fmt=(v,d=1)=>v==null||isNaN(v)?'–':rnd(+v,d).toFixed(d);
const sgn=(v,d=1)=>{if(v==null||isNaN(v))return '–';const r=rnd(+v,d);return (r>0?'+':r<0?'−':'')+Math.abs(r).toFixed(d)};
function ticks(lo,hi,n=5){const span=hi-lo||1,step0=span/n,mag=Math.pow(10,Math.floor(Math.log10(step0))),err=step0/mag,step=(err>=7.5?10:err>=3.5?5:err>=1.5?2:1)*mag;const out=[];for(let v=Math.ceil(lo/step)*step;v<=hi+1e-9;v+=step)out.push(+v.toFixed(10));return out}
function wrap(title,svg,note){return `<figure class="bc">${title?`<figcaption class="bct">${esc(title)}</figcaption>`:''}${svg}${note?`<div class="bcn">${esc(note)}</div>`:''}</figure>`}
function svgOpen(h,label){return `<svg class="bcs" viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(label||'chart')}" preserveAspectRatio="xMidYMid meet" style="font-family:${F}">`}

function line(c){
 const S=(c.series||[]).filter(s=>s.pts&&s.pts.length);if(!S.length)return '';
 const H=SM?260:300,L=SM?36:46,R=SM?92:118,T=14,B=30;const xs=S.flatMap(s=>s.pts.map(p=>+new Date(p[0]))),ys=S.flatMap(s=>s.pts.map(p=>p[1]));
 const x0=Math.min(...xs),x1=Math.max(...xs),yl=Math.min(...ys,0),yh=Math.max(...ys,0),pad=(yh-yl)*.08||1;const y0=yl-pad,y1=yh+pad;
 const X=v=>L+(W-L-R)*(x1===x0?.5:(v-x0)/(x1-x0)),Y=v=>T+(H-T-B)*(1-(v-y0)/(y1-y0));
 let o=svgOpen(H,c.title);
 for(const t of ticks(y0,y1))o+=`<line x1="${L}" x2="${W-R}" y1="${Y(t)}" y2="${Y(t)}" class="${t===0?'bz':'bg'}"/><text x="${L-6}" y="${Y(t)+4}" class="bl" text-anchor="end">${t>0&&!c.plain?'+':''}${+t.toFixed(2)}</text>`;
 const dts=[...new Set(xs)].sort((a,b)=>a-b),every=Math.ceil(dts.length/6);
 dts.forEach((d,i)=>{if((i%every&&i!==dts.length-1)||(i!==dts.length-1&&X(dts[dts.length-1])-X(d)<44))return;const dt=new Date(d);o+=`<text x="${X(d)}" y="${H-10}" class="bl" text-anchor="middle">${c.xn?(i?'':'Game ')+d:dt.toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'})}</text>`});
 const ends=[];
 S.forEach(s=>{const col=vis(s.color);const d=s.pts.map((p,i)=>`${i?'L':'M'}${X(+new Date(p[0])).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
  o+=`<path d="${d}" fill="none" stroke="${col}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><title>${esc(s.name)}</title></path>`;
  const lp=s.pts[s.pts.length-1];o+=`<circle cx="${X(+new Date(lp[0]))}" cy="${Y(lp[1])}" r="3.6" fill="${col}"/>`;ends.push({y:Y(lp[1]),n:s.name,v:lp[1],c:col})});
 if(c.mark){const mx=X(+new Date(c.mark.x));o+=`<line x1="${mx}" x2="${mx}" y1="${T}" y2="${H-B}" class="bmk"/><text x="${mx+4}" y="${T+10}" class="bl">${esc(c.mark.label||'')}</text>`}
 ends.sort((a,b)=>a.y-b.y);for(let i=1;i<ends.length;i++)if(ends[i].y-ends[i-1].y<14)ends[i].y=ends[i-1].y+14;
 ends.forEach(e=>o+=`<text x="${W-R+8}" y="${e.y+4}" class="bv" fill="${e.c}">${esc(SM&&e.n.length>9?e.n.slice(0,8)+'…':e.n)} ${c.plain?fmt(e.v,c.d??1):sgn(e.v)}</text>`);
 if(c.y)o+=`<text x="12" y="${T+(H-T-B)/2}" class="bl" transform="rotate(-90 12 ${T+(H-T-B)/2})" text-anchor="middle">${esc(c.y)}</text>`;
 return wrap(c.title,o+'</svg>',c.note)}

function bars(c){
 const D=c.bars||[];if(!D.length)return '';const H=230,L=40,R=10,T=12,B=34;const vs=D.map(d=>d.v),hi=Math.max(...vs,0),lo=Math.min(...vs,0),pad=(hi-lo)*.06||1;
 const neg=lo<0,y0=neg?lo-pad:0,y1=hi+pad,Y=v=>T+(H-T-B)*(1-(v-y0)/(y1-y0)),bw=(W-L-R)/D.length;let o=svgOpen(H,c.title);
 for(const t of ticks(y0,y1,4))o+=`<line x1="${L}" x2="${W-R}" y1="${Y(t)}" y2="${Y(t)}" class="${t===0?'bz':'bg'}"/><text x="${L-5}" y="${Y(t)+4}" class="bl" text-anchor="end">${neg&&t>0?'+':''}${+t.toFixed(2)}</text>`;
 D.forEach((d,i)=>{const x=L+i*bw+bw*.12,w=Math.max(bw*.76,1.5),y=Y(Math.max(d.v,0)),h=Math.max(Math.abs(Y(d.v)-Y(0)),1);
  o+=`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" class="${d.v>=0?'bp':'bn'}${d.hi?' bh':''}"><title>${esc((d.x||'')+': '+(neg?sgn(d.v,Number.isInteger(d.v)?0:1):+(+d.v).toFixed(Math.abs(d.v)<1?3:1))+(d.tip?' ('+d.tip+')':''))}</title></rect>`});
 const every=Math.ceil(D.length/8),room=Math.max(4,Math.floor(every*bw/5));D.forEach((d,i)=>{if((i%every&&i!==D.length-1)||(i!==D.length-1&&D.length-1-i<every*.6))return;   // the last label never collides with the one before it
 const t=String(d.x==null?'':d.x);o+=`<text x="${L+i*bw+bw/2}" y="${H-12}" class="bl" text-anchor="middle">${esc(t.length>room?t.slice(0,room-1).replace(/[-. ]+$/,'')+'…':t)}</text>`});   // a long name is cut to its own column
 if(c.y)o+=`<text x="10" y="${T+(H-T-B)/2}" class="bl" transform="rotate(-90 10 ${T+(H-T-B)/2})" text-anchor="middle">${esc(c.y)}</text>`;
 return wrap(c.title,o+'</svg>',c.note)}

function scatter(c){
 const P=c.pts||[];if(!P.length)return '';const H=360,L=50,R=16,T=14,B=40;
 const xs=P.map(p=>p.x),ys=P.map(p=>p.y);let x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
 const px=(x1-x0)*.07||1,py=(y1-y0)*.08||.05;x0-=px;x1+=px;y0-=py;y1+=py;if(c.diag){x0=y0=Math.min(x0,y0);x1=y1=Math.max(x1,y1)}
 const X=v=>L+(W-L-R)*(c.inv?(x1-v)/(x1-x0):(v-x0)/(x1-x0)),Y=v=>T+(H-T-B)*(c.inv?(v-y0)/(y1-y0):1-(v-y0)/(y1-y0));
 let o=svgOpen(H,c.title);const yl=v=>c.ypct?Math.round(v*100)+'%':+v.toFixed(2);
 for(const t of ticks(y0,y1,5))o+=`<line x1="${L}" x2="${W-R}" y1="${Y(t)}" y2="${Y(t)}" class="bg"/><text x="${L-6}" y="${Y(t)+4}" class="bl" text-anchor="end">${yl(t)}</text>`;
 for(const t of ticks(x0,x1,6))o+=`<line y1="${T}" y2="${H-B}" x1="${X(t)}" x2="${X(t)}" class="bg"/><text x="${X(t)}" y="${H-B+16}" class="bl" text-anchor="middle">${+t.toFixed(2)}</text>`;
 if(c.fit&&c.band){const [b0,b1]=c.fit,k=+c.band;o+=`<path d="M${X(x0)},${Y(b0+b1*x0+k)}L${X(x1)},${Y(b0+b1*x1+k)}L${X(x1)},${Y(b0+b1*x1-k)}L${X(x0)},${Y(b0+b1*x0-k)}Z" class="bband"/>`}
 if(c.ref){const a=Math.max(x0,y0),b=Math.min(x1,y1);if(b>a)o+=`<line x1="${X(a)}" y1="${Y(a)}" x2="${X(b)}" y2="${Y(b)}" class="bref"/>`}
 if(c.fit){const [b0,b1]=c.fit;o+=`<line x1="${X(x0)}" y1="${Y(b0+b1*x0)}" x2="${X(x1)}" y2="${Y(b0+b1*x1)}" class="bf"/>`}
 if(c.diag)o+=`<line x1="${X(x0)}" y1="${Y(x0)}" x2="${X(x1)}" y2="${Y(x1)}" class="bf"/>`;
 if(c.quad){if(x0<0&&x1>0)o+=`<line y1="${T}" y2="${H-B}" x1="${X(0)}" x2="${X(0)}" class="bz"/>`;if(y0<0&&y1>0)o+=`<line x1="${L}" x2="${W-R}" y1="${Y(0)}" y2="${Y(0)}" class="bz"/>`;
  const q=c.quad;o+=`<text x="${W-R-6}" y="${T+14}" class="bq" text-anchor="end">${esc(q[0]||'')}</text><text x="${L+6}" y="${T+14}" class="bq">${esc(q[1]||'')}</text><text x="${L+6}" y="${H-B-8}" class="bq">${esc(q[2]||'')}</text><text x="${W-R-6}" y="${H-B-8}" class="bq" text-anchor="end">${esc(q[3]||'')}</text>`}
 // every dot gets its label: highlighted ones first, then the rest, each in the first spot around its dot that does not
 // cover another label or dot (right, left, above, below); a label with no free spot is left to the key under the chart
 const boxes=P.map(p=>({x:X(p.x)-4.5,y:Y(p.y)-4.5,w:9,h:9})),hit=(a)=>a.x<L||a.x+a.w>W-R+12||a.y<T-6||a.y+a.h>H-B+2||boxes.some(b=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y);
 let lab='',miss=0;P.forEach(p=>{o+=`<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${p.hi?5.5:4}" class="${p.hi?'bdh':'bd'}"><title>${esc(p.label+': '+p.x+', '+yl(p.y))}</title></circle>`});
 [...P].sort((a,b)=>(b.hi?1:0)-(a.hi?1:0)).forEach(p=>{const cx=X(p.x),cy=Y(p.y),fs=p.hi?11:SM?8.5:9.5,w=String(p.label).length*fs*.6+2,h=fs+1;
  const spots=[[cx+6,cy-h/2],[cx-6-w,cy-h/2],[cx-w/2,cy-7-h],[cx-w/2,cy+7],[cx+5,cy-h-3],[cx-5-w,cy-h-3],[cx+5,cy+3],[cx-5-w,cy+3]];
  const s0=spots.map(([x,y])=>({x,y,w,h})).find(b=>!hit(b));if(!s0){miss++;return}boxes.push(s0);
  lab+=`<text x="${s0.x+1}" y="${s0.y+h-2}" class="${p.hi?'bv':'bvs'}" style="font-size:${fs}px">${esc(p.label)}</text>`});o+=lab;
 if(c.x)o+=`<text x="${L+(W-L-R)/2}" y="${H-6}" class="bl" text-anchor="middle">${esc(c.x)}</text>`;
 if(c.y)o+=`<text x="12" y="${T+(H-T-B)/2}" class="bl" transform="rotate(-90 12 ${T+(H-T-B)/2})" text-anchor="middle">${esc(c.y)}</text>`;
 if(c.r!=null&&!c.quad)o+=`<text x="${W-R-6}" y="${T+14}" class="bv" text-anchor="end">r = ${(+c.r).toFixed(2)}</text>`;
 // the key: every dot by name with its two numbers, so no team is just a dot
 const key=P.length>8?`<details class="bckey"${miss&&P.length<=40?' open':''}><summary>Every ${P.length>12?'team':'point'} on this chart (${P.length})</summary><div>${[...P].sort((a,b)=>c.inv?a.y-b.y:b.y-a.y).map(p=>`<span class="${p.hi?'hi':''}"><b>${esc(p.label)}</b> ${esc(c.xs||c.x||'x')} ${typeof p.x==='number'?+p.x.toFixed(2):esc(p.x)} · ${esc(c.ys||c.y||'y')} ${yl(p.y)}</span>`).join('')}</div></details>`:'';
 return wrap(c.title,o+'</svg>',c.note)+key}

function dumbbell(c){
 const Rw=c.rows||[];if(!Rw.length)return '';const val=r=>`${fmt(r.a)} → ${fmt(r.b)}${c.unit||''}`,H=26+Rw.length*40,L=SM?96:120,R=Math.max(SM?70:60,12+7*Math.max(...Rw.map(r=>val(r).length))),T=24;const all=Rw.flatMap(r=>[r.a,r.b,r.lg]).filter(v=>v!=null);
 let x0=Math.min(...all),x1=Math.max(...all);const p=(x1-x0)*.12||1;x0-=p;x1+=p;const X=v=>L+(W-L-R)*(v-x0)/(x1-x0);
 let o=svgOpen(H,c.title);const lg=c.legend||['Before','After','League'];
 const l0=SM?14:L,l1=l0+24+6.6*lg[0].length,l2=l1+24+6.6*lg[1].length;
 o+=`<circle cx="${l0}" cy="10" r="5" class="dba"/><text x="${l0+9}" y="14" class="bl">${esc(lg[0])}</text><circle cx="${l1}" cy="10" r="5" class="dbb"/><text x="${l1+9}" y="14" class="bl">${esc(lg[1])}</text>${lg[2]?`<line x1="${l2}" x2="${l2}" y1="3" y2="17" class="dbl"/><text x="${l2+6}" y="14" class="bl">${esc(lg[2])}</text>`:''}`;
 Rw.forEach((r,i)=>{const y=T+18+i*40;const better=(r.good==='low')?r.b<r.a:r.b>r.a;
  o+=`<text x="${L-10}" y="${y+4}" class="bv" text-anchor="end">${esc(r.k)}</text><line x1="${X(r.a)}" x2="${X(r.b)}" y1="${y}" y2="${y}" class="${better?'dbg':'dbw'}" stroke-width="5" stroke-linecap="round"/>`;
  if(r.lg!=null)o+=`<line x1="${X(r.lg)}" x2="${X(r.lg)}" y1="${y-11}" y2="${y+11}" class="dbl"/>`;
  o+=`<circle cx="${X(r.a)}" cy="${y}" r="6" class="dba"><title>${esc(lg[0]+': '+r.a)}</title></circle><circle cx="${X(r.b)}" cy="${y}" r="6" class="dbb"><title>${esc(lg[1]+': '+r.b)}</title></circle>`;
  o+=`<text x="${W-R+8}" y="${y+4}" class="bl">${val(r)}</text>`});
 return wrap(c.title,o+'</svg>',c.note)}

function odds(c){ // two sides of one game: a split bar (soccer: home, draw, away)
 const Rw=c.rows||[];if(Rw.length<2)return '';
 if(Rw.length===3){const H=74,[a,d,b]=Rw,wa=(W-20)*a.v,wd=(W-20)*d.v;let o=svgOpen(H,c.title);
  o+=`<rect x="10" y="26" width="${wa}" height="26" rx="6" fill="${vis(a.c)}"/><rect x="${10+wa}" y="26" width="${wd}" height="26" fill="#8d9cbc" opacity=".45"/><rect x="${10+wa+wd}" y="26" width="${W-20-wa-wd}" height="26" rx="6" fill="${vis(b.c)}" opacity=".85"/>`;
  o+=`<text x="12" y="18" class="bv">${esc(a.k)} ${Math.round(a.v*100)}%</text><text x="${10+wa+wd/2}" y="18" class="bv" text-anchor="middle">${esc(d.k)} ${Math.round(d.v*100)}%</text><text x="${W-12}" y="18" class="bv" text-anchor="end">${esc(b.k)} ${Math.round(b.v*100)}%</text>`;
  return wrap(c.title,o+'</svg>',c.note)}const H=74,a=Rw[0],b=Rw[1],wa=(W-20)*a.v;let o=svgOpen(H,c.title);
 o+=`<rect x="10" y="26" width="${wa}" height="26" rx="6" fill="${vis(a.c)}"/><rect x="${10+wa}" y="26" width="${W-20-wa}" height="26" rx="6" fill="${vis(b.c)}" opacity=".85"/>`;
 o+=`<text x="12" y="18" class="bv">${esc(a.k)} ${Math.round(a.v*100)}%</text><text x="${W-12}" y="18" class="bv" text-anchor="end">${esc(b.k)} ${Math.round(b.v*100)}%</text>`;
 return wrap(c.title,o+'</svg>',c.note)}

function hbar(c){ // labelled values (odds2: fantasy points etc.)
 const Rw=(c.rows||[]).filter(r=>r.v!=null);if(!Rw.length)return '';const H=12+Rw.length*34,L=SM?112:130,R=SM?48:60,mx=Math.max(...Rw.map(r=>r.v),1e-9);let o=svgOpen(H,c.title);
 Rw.forEach((r,i)=>{const y=8+i*34,w=(W-L-R)*Math.max(r.v,0)/mx;o+=`<text x="${L-10}" y="${y+17}" class="bv" text-anchor="end">${esc(r.k)}</text><rect x="${L}" y="${y+4}" width="${w}" height="20" rx="5" class="${i===Rw.length-1?'bh2':'bp2'}"/><text x="${L+w+6}" y="${y+18}" class="bv">${fmt(r.v)}</text>`});
 return wrap(c.title,o+'</svg>',c.note)}

function versus(c){
 const Rw=(c.rows||[]).filter(r=>r.a!=null&&r.b!=null);if(!Rw.length)return '';const H=40+Rw.length*38,M=W/2,mx=Math.max(...Rw.flatMap(r=>[Math.abs(r.a),Math.abs(r.b)]),1);
 const lc=vis(c.lc),rc=vis(c.rc);let o=svgOpen(H,c.title);
 o+=`<text x="${M-70}" y="18" class="bv" text-anchor="end" fill="${lc}">${esc(c.left)}</text><text x="${M+70}" y="18" class="bv" fill="${rc}">${esc(c.right)}</text>`;
 Rw.forEach((r,i)=>{const y=34+i*38,s=(M-90)/mx;o+=`<text x="${M}" y="${y+15}" class="bl" text-anchor="middle">${esc(r.k)}</text>`;
  const wa=Math.abs(r.a)*s,wb=Math.abs(r.b)*s;o+=`<rect x="${M-62-wa}" y="${y+3}" width="${wa}" height="18" rx="4" fill="${lc}" opacity="${r.a<0?.45:1}"/><text x="${M-66-wa}" y="${y+16}" class="bv" text-anchor="end">${sgn(r.a)}</text>`;
  o+=`<rect x="${M+62}" y="${y+3}" width="${wb}" height="18" rx="4" fill="${rc}" opacity="${r.b<0?.45:1}"/><text x="${M+66+wb}" y="${y+16}" class="bv">${sgn(r.b)}</text>`});
 return wrap(c.title,o+'</svg>','Faded bars are below average (negative).')}

function fight(c){ // one row per bout: chance for the first-named fighter, centered at 50%
 const Rw=c.rows||[];if(!Rw.length)return '';const H=10+Rw.length*30,L=SM?170:250,R=44,M=L+(W-L-R)/2,cut=SM?24:38;let o=svgOpen(H,c.title);
 o+=`<line x1="${M}" x2="${M}" y1="2" y2="${H-4}" class="bz"/>`;
 Rw.forEach((r,i)=>{const y=6+i*30,w=(W-L-R)*(r.v-.5);o+=`<text x="${L-8}" y="${y+15}" class="bv" text-anchor="end">${esc(r.k.length>cut?r.k.slice(0,cut-1)+'…':r.k)}</text>`;
  o+=`<rect x="${Math.min(M,M+w)}" y="${y+3}" width="${Math.abs(w)||1}" height="16" rx="4" class="${r.v>=.5?'bp':'bn'}"/><text x="${W-R+4}" y="${y+15}" class="bv">${Math.round(r.v*100)}%</text>`});
 return wrap(c.title,o+'</svg>',c.note||'Right of the line: the first-named fighter is the BFS favorite.')}


function range(c){ // one row per team: the 10th-90th percentile range, the middle, and a marker (e.g. wins so far)
 const Rw=c.rows||[];if(!Rw.length)return '';const H=30+Rw.length*28,L=SM?92:130,R=SM?44:60,T=26;
 const all=Rw.flatMap(r=>[r.lo,r.hi,r.cur]).filter(v=>v!=null);let x0=c.min!=null?c.min:Math.min(...all),x1=c.max!=null?c.max:Math.max(...all);if(c.min==null){const p=(x1-x0)*.05||1;x0-=p;x1+=p}
 const X=v=>L+(W-L-R)*(v-x0)/(x1-x0);let o=svgOpen(H,c.title);
 for(const t of ticks(x0,x1,SM?4:6))o+=`<line x1="${X(t)}" x2="${X(t)}" y1="${T-6}" y2="${H-4}" class="bg"/><text x="${X(t)}" y="${T-10}" class="bl" text-anchor="middle">${+t.toFixed(1)}${c.unit||''}</text>`;
 Rw.forEach((r,i)=>{const y=T+8+i*28,col=vis(r.c);o+=`<text x="${L-8}" y="${y+4}" class="bv" text-anchor="end">${esc(SM&&r.k.length>11?r.k.slice(0,10)+'…':r.k)}</text>`;
  o+=`<line x1="${X(r.lo)}" x2="${X(r.hi)}" y1="${y}" y2="${y}" stroke="${col}" stroke-width="8" stroke-linecap="round" opacity=".45"><title>${esc(r.k+': '+fmt(r.lo,0)+' to '+fmt(r.hi,0))}</title></line>`;
  if(r.cur!=null)o+=`<line x1="${X(r.cur)}" x2="${X(r.cur)}" y1="${y-8}" y2="${y+8}" class="dbl"/>`;
  o+=`<circle cx="${X(r.mid)}" cy="${y}" r="5.5" fill="${col}"><title>${esc(r.k+': '+fmt(r.mid,1))}</title></circle><text x="${W-R+8}" y="${y+4}" class="bv">${fmt(r.mid,c.d==null?1:c.d)}${c.unit||''}</text>`});
 return wrap(c.title,o+'</svg>',c.note)}

function calib(c){ // reliability: for each band of predicted chances, how often it really happened (with the count)
 const Rw=(c.rows||[]).filter(r=>r.n>0);if(!Rw.length)return '';const H=SM?300:330,L=46,R=16,T=14,B=40;const X=v=>L+(W-L-R)*v,Y=v=>T+(H-T-B)*(1-v);
 let o=svgOpen(H,c.title);for(const t of [0,.25,.5,.75,1])o+=`<line x1="${L}" x2="${W-R}" y1="${Y(t)}" y2="${Y(t)}" class="bg"/><text x="${L-6}" y="${Y(t)+4}" class="bl" text-anchor="end">${t*100}%</text><text x="${X(t)}" y="${H-B+16}" class="bl" text-anchor="middle">${t*100}%</text>`;
 o+=`<line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(1)}" class="bf"/>`;const mx=Math.max(...Rw.map(r=>r.n));
 Rw.forEach(r=>{const rr=4+10*Math.sqrt(r.n/mx);o+=`<circle cx="${X(r.p)}" cy="${Y(r.y)}" r="${rr.toFixed(1)}" class="bdh"><title>${esc(`BFS said ${Math.round(r.p*100)}%: happened ${Math.round(r.y*100)}% of ${r.n} games`)}</title></circle>`});
 o+=`<text x="${L+(W-L-R)/2}" y="${H-6}" class="bl" text-anchor="middle">${esc(c.x||'BFS win chance before the game')}</text><text x="12" y="${T+(H-T-B)/2}" class="bl" transform="rotate(-90 12 ${T+(H-T-B)/2})" text-anchor="middle">${esc(c.y||'how often it happened')}</text>`;
 return wrap(c.title,o+'</svg>',c.note)}

function cbar(c){ // signed values around zero (correlations, effects), one row each
 const Rw=c.rows||[];if(!Rw.length)return '';const H=12+Rw.length*32,L=SM?126:200,R=SM?50:60,mx=c.max||Math.max(...Rw.map(r=>Math.abs(r.v)),1e-9),M=L+(W-L-R)/2,s=(W-L-R)/2/mx;
 let o=svgOpen(H,c.title);o+=`<line x1="${M}" x2="${M}" y1="2" y2="${H-4}" class="bz"/>`;
 Rw.forEach((r,i)=>{const y=6+i*32,w=r.v*s;o+=`<text x="${L-8}" y="${y+16}" class="bv" text-anchor="end">${esc(SM&&r.k.length>18?r.k.slice(0,17)+'…':r.k)}</text><rect x="${Math.min(M,M+w)}" y="${y+4}" width="${Math.max(Math.abs(w),1)}" height="18" rx="4" class="${r.v>=0?'bp':'bn'}${r.hi?' bh':''}"/><text x="${W-R+6}" y="${y+17}" class="bv">${sgn(r.v,c.d==null?2:c.d)}</text>`});
 return wrap(c.title,o+'</svg>',c.note)}

function pctl(c){ // percentile bars 0-100 with the 50th marked (a player or team profile)
 const Rw=(c.rows||[]).filter(r=>r.v!=null);if(!Rw.length)return '';const H=12+Rw.length*30,L=SM?84:120,R=SM?40:50;const X=v=>L+(W-L-R)*v/100;
 let o=svgOpen(H,c.title);o+=`<line x1="${X(50)}" x2="${X(50)}" y1="2" y2="${H-4}" class="bz"/>`;
 Rw.forEach((r,i)=>{const y=6+i*30;o+=`<text x="${L-8}" y="${y+15}" class="bv" text-anchor="end">${esc(r.k)}</text><rect x="${L}" y="${y+3}" width="${X(100)-L}" height="16" rx="4" class="bgb"/><rect x="${L}" y="${y+3}" width="${Math.max(X(r.v)-L,1)}" height="16" rx="4" class="${r.v>=50?'bp':'bn'}"/><text x="${W-R+6}" y="${y+15}" class="bv">${Math.round(r.v)}</text>`});
 return wrap(c.title,o+'</svg>',c.note)}

function spark(pts,col,w=96,h=26){ // [[date, v]...]
 if(!pts||pts.length<2)return '';const vs=pts.map(p=>p[1]),lo=Math.min(...vs),hi=Math.max(...vs),r=hi-lo||1;
 const d=vs.map((v,i)=>`${i?'L':'M'}${(i*(w-4)/(vs.length-1)+2).toFixed(1)},${(h-3-(v-lo)/r*(h-6)).toFixed(1)}`).join('');
 return `<svg class="bxspk" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="${vis(col)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`}

// a probability distribution: bars are a model's chance of each outcome; c.ov (dots) is a second model or what actually happened;
// highlighted bars are the tail the story asks about, and the outlined bar is the real result
function dist(c){
 const D=c.bars||[];if(!D.length)return '';const H=SM?250:270,L=44,R=12,T=34,B=38;const ov=c.ov||[];
 const hi=Math.max(...D.map(d=>d.p),...ov.map(d=>d.p),.01)*1.12,Y=v=>T+(H-T-B)*(1-v/hi),bw=(W-L-R)/D.length;let o=svgOpen(H,c.title);
 for(const t of ticks(0,hi,4))o+=`<line x1="${L}" x2="${W-R}" y1="${Y(t)}" y2="${Y(t)}" class="${t===0?'bz':'bg'}"/><text x="${L-5}" y="${Y(t)+4}" class="bl" text-anchor="end">${+(t*100).toFixed(1)}%</text>`;
 D.forEach((d,i)=>{const x=L+i*bw+bw*.14,w=Math.max(bw*.72,1.5),y=Y(d.p),h=Math.max(Y(0)-y,.5);
  o+=`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" class="${d.hi?'bdist bdh2':'bdist'}${d.obs?' bobs':''}"><title>${esc(d.k+': '+(d.p*100).toFixed(2)+'%')}</title></rect>`});
 ov.forEach((d,i)=>{const cx=L+i*bw+bw/2;o+=`<circle cx="${cx.toFixed(1)}" cy="${Y(d.p).toFixed(1)}" r="${SM?3.6:4.2}" class="bovd"><title>${esc(d.k+': '+(d.p*100).toFixed(2)+'%')}</title></circle>`});
 if(ov.length>1)o+=`<path d="${ov.map((d,i)=>`${i?'L':'M'}${(L+i*bw+bw/2).toFixed(1)},${Y(d.p).toFixed(1)}`).join('')}" class="bovl"/>`;
 const every=Math.ceil(D.length/(SM?10:16));D.forEach((d,i)=>{if(i%every&&i!==D.length-1)return;o+=`<text x="${L+i*bw+bw/2}" y="${H-B+15}" class="bl" text-anchor="middle">${esc(d.k)}</text>`});
 if(c.x)o+=`<text x="${L+(W-L-R)/2}" y="${H-6}" class="bl" text-anchor="middle">${esc(c.x)}</text>`;
 const lab=c.lab||[];if(lab[0])o+=`<rect x="${L}" y="8" width="12" height="10" rx="2" class="bdist"/><text x="${L+17}" y="17" class="bl">${esc(lab[0])}</text>`;
 if(lab[1])o+=`<circle cx="${L+(SM?190:260)+6}" cy="13" r="4.2" class="bovd"/><text x="${L+(SM?190:260)+15}" y="17" class="bl">${esc(lab[1])}</text>`;
 return wrap(c.title,o+'</svg>',c.note)}

function waterfall(c){ // how pieces add up to a total: each bar starts where the last ended; the total is drawn from zero
 const D=c.rows||[];if(!D.length)return '';const sm=SM,H=Math.max(200,46+D.length*30+34)+(c.actual!=null?16:0),L=sm?118:170,R=sm?50:64,T=12,B=26+(c.actual!=null?16:0);
 let run=0;const seg=D.map(d=>{const a=run;run+=d.v;return {k:d.k,a,b:run,v:d.v,tip:d.tip}});const tot=c.total!=null?c.total:run;
 const vals=seg.flatMap(x=>[x.a,x.b]).concat([0,tot]);const lo=Math.min(...vals),hi=Math.max(...vals),pad=(hi-lo)*.06||1,x0=lo-pad,x1=hi+pad;
 const X=v=>L+(W-L-R)*(v-x0)/(x1-x0),rowH=(H-T-B)/(D.length+1);let o=svgOpen(H,c.title);
 for(const t of ticks(x0,x1,5))o+=`<line y1="${T}" y2="${H-B+(c.actual!=null?-16:0)}" x1="${X(t)}" x2="${X(t)}" class="${t===0?'bz':'bg'}"/><text x="${X(t)}" y="${H-8}" class="bl" text-anchor="middle">${t>0?'+':''}${+t.toFixed(1)}</text>`;
 const lab=s=>esc(sm&&s.length>16?s.slice(0,15)+'…':s);
 seg.forEach((x,i)=>{const y=T+i*rowH+rowH*.18,h=rowH*.64,xa=X(Math.min(x.a,x.b)),w=Math.max(Math.abs(X(x.b)-X(x.a)),1.5);
  o+=`<text x="${L-8}" y="${y+h/2+4}" class="bl" text-anchor="end">${lab(x.k)}</text><rect x="${xa}" y="${y}" width="${w}" height="${h}" rx="2" class="${x.v>=0?'bp':'bn'}"><title>${esc(x.k+': '+sgn(x.v)+(x.tip?' ('+x.tip+')':''))}</title></rect>`;
  o+=`<text x="${Math.max(X(x.a),X(x.b))+5}" y="${y+h/2+4}" class="bv" text-anchor="start">${sgn(x.v)}</text>`;   // always to the right of the bar, clear of the row label
  if(i<seg.length-1)o+=`<line x1="${X(x.b)}" x2="${X(x.b)}" y1="${y+h}" y2="${y+rowH}" class="bmk"/>`});
 const yT=T+D.length*rowH+rowH*.14,hT=rowH*.72;
 o+=`<text x="${L-8}" y="${yT+hT/2+4}" class="bl bvb" text-anchor="end">${esc(c.totalLabel||'Total')}</text><rect x="${X(Math.min(0,tot))}" y="${yT}" width="${Math.max(Math.abs(X(tot)-X(0)),1.5)}" height="${hT}" rx="2" class="bh ${tot>=0?'bp':'bn'}"/><text x="${Math.max(X(tot),X(0))+5}" y="${yT+hT/2+4}" class="bv bvb" text-anchor="start">${sgn(tot)}</text>`;
 if(c.actual!=null){const xa=X(c.actual);o+=`<line x1="${xa}" x2="${xa}" y1="${yT-4}" y2="${yT+hT+4}" class="bref"/><text x="${xa}" y="${yT+hT+16}" class="bl" text-anchor="middle">${esc(c.actualLabel||'Actual')} ${sgn(c.actual)}</text>`}
 return wrap(c.title,o+'</svg>',c.note)}

function box(c){ // the spread of a set of numbers: whiskers 10th-90th percentile, box 25th-75th, line at the median, dots for each value
 const D=(c.rows||[]).filter(r=>r.vals&&r.vals.length);if(!D.length)return '';const sm=SM,L=sm?96:140,R=16,T=12,B=28,rh=sm?44:48,H=T+B+D.length*rh;
 const q=(a,p)=>{const s=[...a].sort((x,y)=>x-y),i=(s.length-1)*p,f=Math.floor(i);return s[f]+(s[Math.min(f+1,s.length-1)]-s[f])*(i-f)};
 const all=D.flatMap(r=>r.vals).concat(c.zero?[0]:[]);const lo=Math.min(...all),hi=Math.max(...all),pad=(hi-lo)*.05||1,x0=lo-pad,x1=hi+pad,X=v=>L+(W-L-R)*(v-x0)/(x1-x0);
 let o=svgOpen(H,c.title);for(const t of ticks(x0,x1,6))o+=`<line y1="${T}" y2="${H-B}" x1="${X(t)}" x2="${X(t)}" class="${t===0?'bz':'bg'}"/><text x="${X(t)}" y="${H-8}" class="bl" text-anchor="middle">${c.sign&&t>0?'+':''}${+t.toFixed(1)}</text>`;
 D.forEach((r,i)=>{const y=T+i*rh+rh/2,v=r.vals,p10=q(v,.1),p25=q(v,.25),p50=q(v,.5),p75=q(v,.75),p90=q(v,.9),col=r.color?vis(r.color):null;
  o+=`<text x="${L-8}" y="${y+4}" class="bl" text-anchor="end">${esc(sm&&r.k.length>13?r.k.slice(0,12)+'…':r.k)}</text>`;
  o+=`<line x1="${X(p10)}" x2="${X(p90)}" y1="${y}" y2="${y}" class="bwk"/><line x1="${X(p10)}" x2="${X(p10)}" y1="${y-6}" y2="${y+6}" class="bwk"/><line x1="${X(p90)}" x2="${X(p90)}" y1="${y-6}" y2="${y+6}" class="bwk"/>`;
  o+=`<rect x="${X(p25)}" y="${y-12}" width="${Math.max(X(p75)-X(p25),2)}" height="24" rx="3" class="bbx${r.hi?' bh':''}"${col?` style="fill:${col};fill-opacity:.28;stroke:${col}"`:''}><title>${esc(`${r.k}: middle half ${fmt(p25)} to ${fmt(p75)}, median ${fmt(p50)}, ${v.length} games`)}</title></rect>`;
  o+=`<line x1="${X(p50)}" x2="${X(p50)}" y1="${y-12}" y2="${y+12}" class="bmd"/>`;
  v.forEach((x,j)=>{o+=`<circle cx="${X(x).toFixed(1)}" cy="${(y+((j*37)%11-5)*.9).toFixed(1)}" r="2.2" class="bdt"/>`});
  if(r.mark!=null)o+=`<path d="M${X(r.mark)},${y-15}l-5,-7h10z" class="bmkr"><title>${esc((r.markLabel||'')+' '+fmt(r.mark))}</title></path>`});
 return wrap(c.title,o+'</svg>',c.note)}

function heat(c){ // a grid of values (rows x columns), coloured from bad to good; each cell shows its number
 const R_=c.rows||[],C_=c.cols||[],V=c.v||[];if(!R_.length||!C_.length)return '';const sm=SM,L=sm?70:110,T=26,B=8,cw=(W-L-6)/C_.length,ch=sm?24:26,H=T+B+R_.length*ch;
 const flat=V.flat().filter(x=>x!=null),lo=c.lo!=null?c.lo:Math.min(...flat),hi=c.hi!=null?c.hi:Math.max(...flat),mid=c.mid!=null?c.mid:(lo+hi)/2;
 const colr=v=>{if(v==null)return 'transparent';const t=v>=mid?Math.min(1,(v-mid)/((hi-mid)||1)):-Math.min(1,(mid-v)/((mid-lo)||1));const g=c.inv?-t:t;
  return g>=0?`rgba(34,197,94,${(.12+.68*g).toFixed(2)})`:`rgba(239,68,68,${(.12+.68*-g).toFixed(2)})`};
 let o=svgOpen(H,c.title);const ev=Math.ceil(C_.length/(sm?6:10));
 C_.forEach((k,j)=>{if(j%ev&&j!==C_.length-1)return;o+=`<text x="${L+j*cw+cw/2}" y="${T-8}" class="bl" text-anchor="middle">${esc(k)}</text>`});
 R_.forEach((r,i)=>{const y=T+i*ch;o+=`<text x="${L-6}" y="${y+ch/2+4}" class="bl" text-anchor="end">${esc(r)}</text>`;
  C_.forEach((k,j)=>{const v=(V[i]||[])[j];o+=`<rect x="${L+j*cw+1}" y="${y+1}" width="${cw-2}" height="${ch-2}" rx="3" fill="${colr(v)}"><title>${esc(`${r}, ${k}: ${v==null?'–':(c.sign?sgn(v,c.d??1):fmt(v,c.d??1))}`)}</title></rect>`;
   if(v!=null&&cw>=(sm?26:30))o+=`<text x="${L+j*cw+cw/2}" y="${y+ch/2+4}" class="bl bhv" text-anchor="middle">${c.sign?sgn(v,c.d??0):fmt(v,c.d??0)}</text>`})});
 return wrap(c.title,o+'</svg>',c.note)}

function draw(c,small){SM=small||(window.innerWidth||800)<600;W=SM?400:640;try{return ({waterfall,box,heat,line,bars,scatter,dumbbell,odds,odds2:hbar,hbar,versus,fight,range,calib,cbar,pctl,dist})[c.type](c)||''}catch(e){console.warn('BFS chart',c&&c.type,e);return ''}}
return {draw,spark,vis,fmt,sgn,esc};
})();

window.BFSC=BFSC;

/* BFS · Best Friend Sports: the shell of the site (sport bar, section bar, phone app bar, the hub where every sport's
   pages render) and the shared helpers. The NFL fantasy tools keep their own panes (players, live, news, league, draft,
   help, learn); the section bar links to them. Data: data/*.json from the data job (BFS Power, fantasy rankings,
   stories, UFC ratings, boxing belts) and ESPN's public API read by the visitor's browser (scores, standings, box
   scores, headlines). */
const BFS=(()=>{
const $=id=>document.getElementById(id),E=BFSC.esc;
const SP={
 nfl:{n:'NFL',e:'football/nfl',hs:'nfl',team:1},
 nba:{n:'NBA',e:'basketball/nba',hs:'nba',team:1,fant:1},
 nhl:{n:'NHL',e:'hockey/nhl',hs:'nhl',team:1,fant:1},
 mlb:{n:'MLB',e:'baseball/mlb',hs:'mlb',team:1,fant:1},
 wnba:{n:'WNBA',e:'basketball/wnba',hs:'wnba',team:1},
 // soccer: one entry in the sport bar, a league picker in the section bar
 soccer:{n:'Soccer',grp:1},
 play:{n:'Quizzes',grp:1},
 epl:{n:'Premier League',s:'EPL',e:'soccer/eng.1',hs:'soccer',team:1,soc:1},
 laliga:{n:'La Liga',s:'LaLiga',e:'soccer/esp.1',hs:'soccer',team:1,soc:1},
 bund:{n:'Bundesliga',s:'Bundesliga',e:'soccer/ger.1',hs:'soccer',team:1,soc:1},
 seriea:{n:'Serie A',s:'Serie A',e:'soccer/ita.1',hs:'soccer',team:1,soc:1},
 ligue1:{n:'Ligue 1',s:'Ligue 1',e:'soccer/fra.1',hs:'soccer',team:1,soc:1},
 mls:{n:'MLS',s:'MLS',e:'soccer/usa.1',hs:'soccer',team:1,soc:1},
 ucl:{n:'Champions League',s:'UCL',e:'soccer/uefa.champions',hs:'soccer',soc:1,cup:1},
 ncaaf:{n:'College Football',s:'CFB',e:'football/college-football',hs:'college-football',team:1,coll:1,q:'&groups=80&limit=300'},
 ncaam:{n:"Men's College Basketball",s:'CBB',e:'basketball/mens-college-basketball',hs:'mens-college-basketball',team:1,coll:1,q:'&groups=50&limit=400'},
 mma:{n:'UFC',e:'mma/ufc',hs:'mma'},
 boxing:{n:'Boxing',e:'boxing'}};
const ORDER=['all','nfl','nba','nhl','mlb','soccer','wnba','ncaaf','ncaam','mma','boxing','play'];
const SOC=['epl','laliga','bund','seriea','ligue1','mls','ucl'];        // soccer leagues (UCL: scores, tables, news only)
const TEAMS=['nfl','nba','nhl','mlb','epl','laliga','bund','seriea','ligue1','mls','wnba','ncaaf','ncaam'];   // the team sports BFS rates (data/<sport>.json)
const isSoc=s=>!!(SP[s]&&SP[s].soc);
const lsG=k=>{try{return localStorage.getItem(k)}catch(e){return null}},lsS=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const ICON={all:'<path d="M4 5h7v6H4zM13 5h7v3h-7zM13 10h7v9h-7zM4 13h7v6H4z"/>',nfl:'<ellipse cx="12" cy="12" rx="9" ry="5.6" transform="rotate(-35 12 12)"/><path d="M9.5 14.5l5-5M10.6 11.3l2.1 2.1M12.3 9.6l2.1 2.1"/>',
 nba:'<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5v17M6 6c3 3 3 9 0 12M18 6c-3 3-3 9 0 12"/>',box:'<path d="M7 15.5V9.2C7 5.8 9 4 12.2 4 16 4 18.5 6 18.5 9.4c0 2.6-1.2 3.6-2 6.1zM7 9.5H5.6C4.4 9.5 4 10.4 4 11.3s.8 2 3 2h3M7.6 17.5h8.6V20H7.6z"/>',nhl:'<path d="M6 4l6 12h7"/><ellipse cx="9" cy="18.5" rx="3.5" ry="1.5"/>',
 mlb:'<circle cx="12" cy="12" r="8.5"/><path d="M7 5.5c2 3.5 2 9.5 0 13M17 5.5c-2 3.5-2 9.5 0 13"/>',wnba:'<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M5 7.5c4 2 4 7 0 9M19 7.5c-4 2-4 7 0 9"/>',ncaaf:'<path d="M6 4v16M18 4v16M6 9h12"/><path d="M12 9v11"/>',
 ncaam:'<circle cx="12" cy="9" r="5.5"/><path d="M6.5 9h11M8 14l1 6h6l1-6"/>',mma:'<path d="M7 10V7a2 2 0 0 1 4 0v2M11 9V6a2 2 0 0 1 4 0v4M15 9a2 2 0 0 1 4 0v4a7 7 0 0 1-7 7h-1a6 6 0 0 1-6-6v-2a2 2 0 0 1 4 0"/>',
 boxing:'<path d="M7 8a5 5 0 0 1 10 0v4a5 5 0 0 1-5 5H9l-2 3V8z"/><path d="M11 9h4"/>',soccer:'<circle cx="12" cy="12" r="8.5"/><path d="M12 8.2l3.2 2.3-1.2 3.8h-4l-1.2-3.8zM12 8.2V3.6M15.2 10.5l4.3-1.4M14 14.3l2.6 3.7M10 14.3l-2.6 3.7M8.8 10.5L4.5 9.1"/>',news:'<path d="M4.5 5h12v14h-10a2 2 0 0 1-2-2zM16.5 9h3v8a2 2 0 0 1-2 2M7.5 8.5h6M7.5 12h6M7.5 15h4"/>',fav:'<path d="M12 4.2l2.4 4.9 5.4.8-3.9 3.8.9 5.3-4.8-2.5-4.8 2.5.9-5.3-3.9-3.8 5.4-.8z"/>',
 home:'<path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',scores:'<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M12 5v14M3.5 12h17"/>',
 search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',play:'<circle cx="12" cy="12" r="8.5"/><path d="M9.4 9.6a2.7 2.7 0 1 1 3.9 2.5c-.9.5-1.3 1-1.3 2M12 16.8v.1"/>',ask:'<path d="M4 5.5h16v10H9l-5 4z"/><path d="M8.5 9.5h7M8.5 12h4.5"/>'};
// the sections of each sport: [view, label, NFL pane it opens (the NFL fantasy tools) or nothing (a hub page), 1 = a fantasy
// section (they show in their own bar once you open Fantasy, so the sport's main bar stays simple)]
const SEC={
 all:[['news','News'],['scores','Scores'],['fav','Favorites'],['power','Power Rankings'],['pr','Player Rankings'],['accuracy','How Accurate']],
 team:[['news','News'],['scores','Scores'],['power','Power Rankings'],['pr','Player Rankings'],['odds','Playoff Odds'],['standings','Standings'],['leaders','Leaders & Awards'],['inj','Injuries'],
  ['fantasy','Fantasy',null,1],['fstart','Start / Sit',null,1],['fwaiver','Waivers',null,1],['ftrade','Trades',null,1],['fdraft','Draft',null,1],['fleague','My League',null,1],['flearn','Learn',null,1]],
 nfl:[['news','News'],['scores','Scores','live'],['power','Power Rankings'],['pr','Player Rankings'],['odds','Playoff Odds'],['standings','Standings'],['leaders','Leaders & Awards'],['inj','Injuries'],
  ['fantasy','Fantasy','players',1],['fstart','Start / Sit','help/calls',1],['fwaiver','Waivers','help/tg',1],['ftrade','Trades','help/mta',1],['fdraft','Draft','draft',1],['fleague','My League','league',1],['flearn','Learn','learn',1]],
 mma:[['news','News'],['events','Fights'],['rankings','Rankings']],
 boxing:[['news','News'],['champs','Champions']],
 soc:[['news','News'],['scores','Scores'],['power','Power & Odds'],['standings','Table'],['leaders','Top Scorers']],
 cup:[['news','News'],['scores','Scores'],['standings','Table']],
 play:[['games','Quizzes & Pick\'em']]};
const OLDV={today:'news',stories:'news'};      // old links keep working
const st={sport:'all',view:'news',day:null,timer:null,live:{},D:{},at:{},req:0};

// ------------------------------------------------------------------ data
// a file that fails on a bad connection is asked for twice more before the page says it isn't there; two asks at once share one download
const nap=ms=>new Promise(r=>setTimeout(r,ms)),PEND={};
async function grab(u,o,tries=3){for(let i=0;;i++){try{const r=await fetch(u,o);if(r.ok)return await r.json();const e=new Error(r.status);e.no=r.status<500&&r.status!==429;throw e}catch(e){if(e.no||i>=tries-1)throw e;await nap(500*(i*2+1))}}}
async function data(name,maxAge=6e5){
 if(name==='ucl')return null;      // the Champions League is scores, tables and news only: there is no model file for it
 if(st.D[name]&&Date.now()-st.at[name]<maxAge)return st.D[name];
 const pre=window.BFSPRE&&BFSPRE[name];if(pre){delete BFSPRE[name];const d=await pre;if(d){st.D[name]=d;st.at[name]=Date.now();return d}}   // (asked for while the page itself was still arriving)
 try{const d=await (PEND[name]||(PEND[name]=grab(`data/${name}.json`,{cache:'no-cache'}).finally(()=>delete PEND[name])));st.D[name]=d;st.at[name]=Date.now()}
 catch(e){console.warn('BFS data',name,e);if(!st.D[name])return null}
 return st.D[name]}
const etDay=(d=new Date())=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);return p.replace(/-/g,'')};
const addDays=(ymd,n)=>{const d=new Date(Date.UTC(+ymd.slice(0,4),+ymd.slice(4,6)-1,+ymd.slice(6,8)+n));return d.toISOString().slice(0,10).replace(/-/g,'')};
const niceDay=ymd=>new Date(Date.UTC(+ymd.slice(0,4),+ymd.slice(4,6)-1,+ymd.slice(6,8),12)).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
const NFLAB={WSH:'WAS',LAR:'LA'};
const tid=(sport,t)=>sport==='nfl'?(NFLAB[t.abbreviation]||t.abbreviation):String(t.id);

// ------------------------------------------------------------------ ESPN scoreboards and headlines (live, in the browser)
const SBC={};
// a team's top performer in an ESPN scoreboard game (ESPN's overall "rating" leader when it has one)
function lead(x){const L=(x.leaders||[]).filter(c=>(c.leaders||[]).length);const c=L.find(c=>c.name==='rating')||L[0];if(!c)return '';const l=c.leaders[0],a=l.athlete||{};return `${a.shortName||a.displayName||''} ${l.displayValue||''}`.trim()}
async function scoreboard(sport,ymd){
 const k=sport+ymd;if(SBC[k]&&Date.now()-SBC[k].at<25000)return SBC[k].v;
 const s=SP[sport];const u=`https://site.api.espn.com/apis/site/v2/sports/${s.e}/scoreboard?dates=${ymd}${s.q||'&limit=300'}`;
 const r=await fetch(u);if(!r.ok)throw new Error('ESPN '+r.status);const d=await r.json();let v;
 if(sport==='mma')v=(d.events||[]).map(e=>({id:e.id,name:e.name,date:e.date,state:(e.status&&e.status.type||{}).state,detail:(e.status&&e.status.type||{}).shortDetail,mma:1,
  bouts:(e.competitions||[]).length,main:(e.competitions||[]).slice(-1).map(c=>(c.competitors||[]).map(x=>x.athlete&&x.athlete.displayName).join(' vs '))[0]}));
 else v=(d.events||[]).map(e=>{const c=e.competitions[0],ty=(e.status||c.status||{}).type||{},cs={};(c.competitors||[]).forEach(x=>cs[x.homeAway]=x);
  const side=x=>x?{id:tid(sport,x.team),eid:x.team.id,ab:x.team.abbreviation,n:x.team.shortDisplayName||x.team.displayName,logo:x.team.logo,c:x.team.color,c2:x.team.alternateColor,
   score:x.score,rec:((x.records||[]).find(r=>r.type==='total'||r.name==='overall'||r.type==='ytd')||{}).summary,rank:x.curatedRank&&x.curatedRank.current<99?x.curatedRank.current:null,win:x.winner,ld:lead(x),pp:((x.probables||[])[0]||{}).athlete?(((x.probables[0].athlete.shortName||x.probables[0].athlete.displayName)||'')+((x.probables[0].statistics||[]).length?' ('+x.probables[0].statistics.map(z=>z.displayValue+' '+(z.abbreviation||'')).slice(0,2).join(', ')+')':'')):''}:null;
  const sit=c.situation||{};
  return {id:e.id,date:e.date,state:ty.state,detail:ty.shortDetail||ty.detail,done:ty.completed,neutral:c.neutralSite,note:(c.notes||[]).map(n=>n.headline).filter(Boolean).join(' · '),
   tv:[...new Set((c.broadcasts||[]).flatMap(b=>b.names||[]))].join(', '),line:c.odds&&c.odds[0]&&c.odds[0].details,h:side(cs.home),a:side(cs.away),
   hl:(((c.headlines||[])[0]||{}).shortLinkText)||'',sit:sit.downDistanceText||(sit.outs!=null?`${sit.outs} out${sit.outs===1?'':'s'}`:'')||sit.lastPlay&&sit.lastPlay.text||''}});
 SBC[k]={at:Date.now(),v};return v}
// off-the-field legal and private matters stay out, as in BFS's own stories (sports/news_multi.py)
const OFFF=/\b(arrest\w*|charged|indict\w*|lawsuit|sued|suing|police|jail|assault\w*|domestic|dui|divorce|girlfriend|boyfriend|sexual|rape|harass\w*|felony|misdemeanor|custody)\b/i,HLC={};
async function headlines(sport,n=12,fresh=6e5){
 if(HLC[sport]&&Date.now()-HLC[sport].at<fresh)return HLC[sport].v.slice(0,n);
 let v=[],lost=0;
 if(sport==='boxing'){const X=await data('boxing');v=((X&&X.news)||[]).filter(x=>!/^[\w ]{0,30}(schedule|champions list)$/i.test(x.t)).map(x=>({t:x.t,d:x.d,u:x.u,img:x.img,at:x.at,by:x.by,sport}))}
 else{try{const d=await grab(`https://site.api.espn.com/apis/site/v2/sports/${SP[sport].e}/news?limit=25`,undefined,2);
  v=(d.articles||[]).filter(a=>a.headline&&a.links&&a.links.web&&!OFFF.test(a.headline)).map(a=>({id:a.id||String(a.links.web.href).replace(/\D+/g,' ').trim().split(' ')[0],p:(a.categories||[]).filter(c=>c.type==='athlete'&&c.athleteId).map(c=>({id:c.athleteId})),tm:(a.categories||[]).filter(c=>c.type==='team'&&c.teamId).map(c=>({id:c.teamId,ab:((c.team||{}).abbreviation)||''})),t:a.headline,d:a.description||'',u:a.links.web.href,img:((a.images||[]).find(i=>i.url)||{}).url,at:a.published,by:a.byline||'',sport,type:a.type}))}catch(e){v=[];lost=1}}
 HLC[sport]={at:Date.now()-(lost?57e4:0),v};return v.slice(0,n)}

// a rating gap (home edge included) as a win chance; college basketball bends it a little (sports/model.py bend)
function winP(M,gap){let z=M.s*gap;const b=M.bend;if(b){const x=Math.max(-b[2],Math.min(b[2],z));z+=(b[0]-1)*x+b[1]*x*x*x}return 1/(1+Math.exp(-z))}
// the data job's own row for an ESPN game (the NFL's rows have nflverse ids, so those go by teams and day)
const nextOf=(sport,g,D)=>{const L=D&&D.next||[];return L.find(x=>String(x.id)===String(g.id))||(sport==='nfl'?L.find(x=>x.h===g.h.id&&x.a===g.a.id&&Math.abs(new Date(g.date)/864e5-(x.t+10957))<3):null)};
// a Strong Pick: BFS's chance is as high as the ones that were right 75% of the time or more on past seasons (sports/model.py strong)
const strongPick=(sport,g,D)=>{if(!g.h||!g.a)return false;const n=nextOf(sport,g,D);return !!(n&&n.strong)},STRONG='<i class="spk" title="BFS\'s surest picks: on past seasons, picks like this one were right at least 75% of the time">Strong Pick</i>';
// BFS's win chance for an ESPN game: the data job's number when it has the game, else from the published ratings (no rest)
function bfsOdds(sport,g,D){
 if(!D||!g.h||!g.a||isSoc(sport))return null;const n=nextOf(sport,g,D);if(n&&n.p!=null)return n.p;
 const T=D.teams||{},h=T[g.h.id],a=T[g.a.id],M=D.model;if(!h||!a||!M)return null;
 return winP(M,h.P-a.P+(g.neutral?0:M.hfa))}
const pctS=p=>Math.round(p*100)+'%';
// soccer: BFS's home win / draw / away win chances (the data job's numbers, else from Power with the tested formula)
function bfsOdds3(sport,g,D){
 if(!D||!g.h||!g.a)return null;const n=(D.next||[]).find(x=>String(x.id)===String(g.id));if(n&&n.pH!=null)return {h:n.pH,d:n.pD,a:n.pA};
 const T=D.teams||{},h=T[g.h.id],a=T[g.a.id],M=D.model;if(!h||!a||!M||M.c==null)return null;
 const z=M.s*(h.P-a.P+(g.neutral?0:M.hfa)),ph=1/(1+Math.exp(M.c-z)),pa=1/(1+Math.exp(M.c+z)),pd=Math.max(1e-6,1-ph-pa),k=ph+pd+pa;return {h:ph/k,d:pd/k,a:pa/k}}
function odds3Bar(g,o){const c=t=>BFSC.vis(t.c,t.c2);return `<span class="bodds b3" title="BFS chances: home win, draw, away win"><span style="width:${o.h*100}%;background:${c(g.h)}"></span><span class="b3d" style="width:${o.d*100}%"></span><span style="width:${o.a*100}%;background:${c(g.a)}"></span></span>`}

function logo(src,alt,cls='tl'){return src?`<img class="${cls}" src="${E(src)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`:`<span class="${cls} tlx">${E((alt||'?').slice(0,3))}</span>`}
const tm12=iso=>new Date(iso).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
// one game, theScore-style: two team rows (logo, name, record, score) and the status on the right; BFS's chance below
function gameCard(sport,g,D){
 if(g.mma)return `<a class="sg sgmma" href="#s/mma/events"><div class="sgteams"><b class="sgev">${E(g.name)}</b><span class="bmut">${E(g.main||'')} · ${g.bouts} bouts</span></div><div class="sgside${g.state==='in'?' on':''}">${g.state==='in'?'<i class="bxdot"></i>LIVE':g.state==='post'?'Final':E(new Date(g.date).toLocaleDateString(undefined,{weekday:'short'}))+'<br>'+E(tm12(g.date))}</div></a>`;
 const soc=isSoc(sport),p=bfsOdds(sport,g,D),p3=soc?bfsOdds3(sport,g,D):null,live=g.state==='in',pre=g.state==='pre',fin=g.state==='post';
 const anyWin=fin&&((g.h&&g.h.win)||(g.a&&g.a.win));
 const row=(t,s)=>{if(!t)return '';const won=fin&&t.win,lost=anyWin&&!t.win&&s!=null;return `<div class="sgr${won?' w':''}${lost?' l':''}">${logo(t.logo,t.ab)}<span class="sgn">${t.rank?`<i class="bxrk">${t.rank}</i>`:''}<b>${E(t.n)}</b><small>${E(t.rec||'')}</small></span>${pre?'':`<b class="sgs">${E(s??'')}</b>`}${won?'<i class="sgw" aria-label="winner">◀</i>':''}</div>`};
 const side=live?`<i class="bxdot"></i>${E(g.detail||'Live')}`:fin?E(g.detail||'Final'):`${E(tm12(g.date))}${g.tv?`<small>${E(g.tv.split(',')[0])}</small>`:''}`;
 let odds='';if(p3&&g.a&&g.h)odds=`<div class="sgo">${odds3Bar(g,p3)}<span>BFS ${E(g.h.ab||g.h.n)} ${pctS(p3.h)} · Draw ${pctS(p3.d)} · ${E(g.a.ab||g.a.n)} ${pctS(p3.a)}${strongPick(sport,g,D)?STRONG:''}</span></div>`;
 else if(p!=null&&g.a&&g.h){const fav=p>=.5?g.h:g.a;odds=`<div class="sgo"><span class="bodds" title="BFS win chance before the game"><span style="width:${(1-p)*100}%;background:${BFSC.vis(g.a.c,g.a.c2)}"></span><span style="width:${p*100}%;background:${BFSC.vis(g.h.c,g.h.c2)}"></span></span><span>BFS ${E(fav.ab||fav.n)} ${pctS(Math.max(p,1-p))}${g.line?` · ${E(g.line)}`:''}${strongPick(sport,g,D)?STRONG:''}</span></div>`}
 return `<a class="sg${live?' bxlive':''}" href="#g/${sport}/${E(g.id)}"><div class="sgteams">${soc?row(g.h,g.h&&g.h.score)+row(g.a,g.a&&g.a.score):row(g.a,g.a&&g.a.score)+row(g.h,g.h&&g.h.score)}</div><div class="sgside${live?' on':''}">${side}</div>${live&&g.sit?`<div class="sgsit bmut">${E(g.sit)}</div>`:''}${!pre&&g.a&&g.h&&(g.a.ld||g.h.ld)?`<div class="sglead"><span>★</span>${[g.a,g.h].filter(t=>t.ld).map(t=>`<b>${E(t.ab)}</b> ${E(t.ld)}`).join(' · ')}</div>`:''}${pre&&g.a&&g.h&&(g.a.pp||g.h.pp)?`<div class="sglead"><span>⚾</span>${E(g.a.pp||'TBD')} vs ${E(g.h.pp||'TBD')}</div>`:''}${odds}${fin&&g.hl?`<div class="sgnote bmut">${E(g.hl)}</div>`:''}${g.note?`<div class="sgnote bmut">${E(g.note)}</div>`:''}</a>`}
// a small chip for the scores strip on the home page
function chip(sport,g,D){
 if(g.mma)return `<a class="schip" href="#s/mma/events"><span class="scs">UFC · ${g.state==='in'?'<b class="lv">LIVE</b>':g.state==='post'?'Final':E(new Date(g.date).toLocaleDateString(undefined,{month:'short',day:'numeric'}))}</span><span class="scev">${E((g.main||g.name||'').slice(0,34))}</span></a>`;
 const pre=g.state==='pre',live=g.state==='in';
 const r=t=>t?`<span class="scr${g.state==='post'&&t.win?' w':''}">${logo(t.logo,t.ab,'tls')}<b>${t.rank?`<i class="bxrk">${t.rank}</i>`:''}${E(t.ab||t.n)}</b><em>${pre?'':E(t.score??'')}</em></span>`:'';
 const p=pre?bfsOdds(sport,g,D):null,o3=pre&&isSoc(sport)?bfsOdds3(sport,g,D):null;
 let pk='';if(p!=null)pk=`BFS ${E((p>=.5?g.h:g.a).ab||'')} ${pctS(Math.max(p,1-p))}`;else if(o3){const m=Math.max(o3.h,o3.d,o3.a);pk=`BFS ${m===o3.d?'Draw':E((m===o3.h?g.h:g.a).ab||'')} ${pctS(m)}`}
 return `<a class="schip${live?' live':''}" href="#g/${sport}/${E(g.id)}"><span class="scs">${E(SP[sport].s||SP[sport].n)} · ${live?`<b class="lv">${E(g.detail||'LIVE')}</b>`:pre?E(tm12(g.date)):E(g.detail||'Final')}</span>${isSoc(sport)?r(g.h)+r(g.a):r(g.a)+r(g.h)}${pk?`<span class="scp">${pk}</span>`:''}</a>`}

// ------------------------------------------------------------------ the shell: header rows, sport bar, section bar, app bar
function views(sport){if(sport==='soccer')sport=lastSoc();if(isSoc(sport))return SP[sport].cup?SEC.cup:sport==='epl'?SEC.soc.slice(0,3).concat([['pr','Player Rankings']],SEC.soc.slice(3)):SEC.soc;return SEC[sport]||SEC.team.filter(v=>(!v[3]||(SP[sport]||{}).fant)&&(!(v[0]==='odds'||v[0]==='inj')||PRO.includes(sport)))}
const PRO=['nfl','nba','nhl','mlb','wnba'];      // the leagues with playoff odds and an injury report
function lastSoc(){const v=lsG('bfs_soc');return SOC.includes(v)?v:'epl'}
const PANE_SEC={players:'fantasy',live:'scores',news:'news',league:'fleague',draft:'fdraft',learn:'flearn'};
// the NFL's fantasy sections are panes of the NFL page (and the Start / Sit, Waivers and Trades sections are tabs of its Help pane)
function curSec(){const tab=document.body.dataset.tab;if(tab==='hub')return st.view;if(st.sport!=='nfl')return '';
 const h=(location.hash||'').slice(1),m=SEC.nfl.find(v=>v[2]&&v[2].includes('/')&&(h===v[2]||h.startsWith(v[2]+'/')));if(m)return m[0];
 if(tab==='help'){const k=typeof SUBSEL!=='undefined'&&SUBSEL.help||'calls';return k==='tg'?'fwaiver':k==='mta'?'ftrade':'fstart'}
 return PANE_SEC[tab]||''}
function secHref(sport,v){return v[2]?'#'+v[2]:`#s/${sport}/${v[0]}`}
function shell(){
 const top=document.querySelector('header.top');if(!top||$('subnav'))return;
 const inn=top.querySelector('.in');
 // a site-wide search box (wide screens; phones open it from the search button)
 if(inn&&!$('gsform')){const f=document.createElement('form');f.id='gsform';f.className='gsform';f.setAttribute('role','search');
  f.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true">${ICON.search}</svg><input id="gsq" type="search" autocomplete="off" placeholder="Search teams, players, stories…" aria-label="Search BFS"><div class="gsac" id="gsac" hidden></div>`;
  const ask=$('qsbtn')||$('askbtn');inn.insertBefore(f,ask)}
 const sb=$('sportbar');const sn=document.createElement('nav');sn.id='subnav';sn.className='subnav';sn.setAttribute('aria-label','Sections');sb.after(sn);
 // the NFL fantasy controls and the NFL score ticker scroll with the page instead of sitting in the sticky header
 const main=$('main');const nb=document.createElement('div');nb.id='nflbar';nb.className='nflbar';
 ['ctrl','ticker'].forEach(c=>{const el=c==='ticker'?$('ticker'):top.querySelector('.ctrl');if(el)nb.appendChild(el)});if(main)main.prepend(nb);
 // the phone app bar
 const ab=document.createElement('nav');ab.id='appbar';ab.className='appbar';ab.setAttribute('aria-label','BFS');
 ab.innerHTML=[['home','News','#s/all/news'],['scores','Scores',''],['fav','Favorites','#s/all/fav'],['search','Search','']].map(([k,l,h])=>`<${h?'a href="'+h+'"':'button type="button"'} data-ab="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k==='home'?'news':k]}</svg><span>${l}</span></${h?'a':'button'}>`).join('');
 document.body.appendChild(ab);document.body.classList.add('bfs2');
 ab.addEventListener('click',e=>{const b=e.target.closest('[data-ab]');if(!b)return;const k=b.dataset.ab;
  if(k==='scores'){e.preventDefault();const s=st.sport==='play'?'all':st.sport;location.hash=s==='nfl'?'live':s==='mma'?'s/mma/events':s==='boxing'?'s/boxing/champs':`s/${s}/scores`}
  else if(k==='search'){e.preventDefault();BFS.search.open()}
  else if(k==='ask'){e.preventDefault();const a=$('askbtn')||$('botfab');if(a)a.click()}});
 new MutationObserver(()=>paint()).observe(document.body,{attributes:true,attributeFilter:['data-tab','data-sport']});
 // a tab inside an NFL pane (Help's Waivers & trades, say) changes which section is lit
 addEventListener('hashchange',()=>setTimeout(paint,0));document.addEventListener('click',e=>{if(e.target.closest('.subtabs [data-sub]'))setTimeout(paint,60)})}
function bar(){
 const b=$('sportbar');if(!b)return;shell();
 b.innerHTML=ORDER.map(k=>`<a href="${k==='nfl'?'#s/nfl/news':k==='soccer'?`#s/${lastSoc()}/news`:`#s/${k}/${views(k)[0][0]}`}" data-sport="${k}" class="${st.sport===k||(k==='soccer'&&isSoc(st.sport))?'on':''}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg><span>${k==='all'?'Home':E(SP[k].s||SP[k].n)}</span></a>`).join('');
 paint()}
function paint(){
 const sp=st.sport,b=$('sportbar');if(b)b.querySelectorAll('[data-sport]').forEach(a=>{a.classList.toggle('on',a.dataset.sport===sp||(a.dataset.sport==='soccer'&&isSoc(sp)));if(a.dataset.sport==='soccer')a.setAttribute('href',`#s/${isSoc(sp)?sp:lastSoc()}/news`)});
 const on=b&&b.querySelector('.on');if(on&&on.scrollIntoView&&b.scrollWidth>b.clientWidth){const r=on.getBoundingClientRect(),R=b.getBoundingClientRect();if(r.left<R.left||r.right>R.right)b.scrollLeft+=r.left-R.left-R.width/2+r.width/2}
 const sn=$('subnav');if(sn){const cs=curSec();
  const lead=isSoc(sp)?`<label class="snt snsel"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON.soccer}</svg><select aria-label="League" onchange="BFS.go(this.value,BFS.views(this.value).some(v=>v[0]===BFS.st.view)?BFS.st.view:'news')">${SOC.map(k=>`<option value="${k}"${k===sp?' selected':''}>${E(SP[k].n)}</option>`).join('')}</select></label>`
   :`<span class="snt"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[sp]||ICON.all}</svg>${E(sp==='all'?'All sports':SP[sp].s||SP[sp].n)}</span>`;
  const vs=views(sp),inF=vs.some(v=>v[3]&&v[0]===cs);
  // inside Fantasy: a back link to the sport and the fantasy sections; elsewhere: the sport's sections and one Fantasy link
  const items=inF?vs.filter(v=>v[3]):vs.filter(v=>!v[3]||v[0]==='fantasy');
  const head2=inF?`<a class="snt snback" href="${secHref(sp,vs[0])}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[sp]||ICON.soccer}</svg>${E(SP[sp].s||SP[sp].n)}</a><span class="snf">Fantasy</span>`:lead;
  sn.innerHTML=head2+items.map(v=>`<a href="${secHref(sp,v)}" class="${v[0]===cs?'on':''}">${E(inF?(v[0]==='fantasy'?'Rankings':v[1]):v[1])}</a>`).join('');
  const o=sn.querySelector('a.on');if(o&&sn.scrollWidth>sn.clientWidth){const r=o.getBoundingClientRect(),R=sn.getBoundingClientRect();if(r.left<R.left||r.right>R.right)sn.scrollLeft+=r.left-R.left-24}}
 const tab=document.body.dataset.tab;document.body.dataset.nflx=sp==='nfl'&&['players','news','league','draft','help','learn'].includes(tab)?'1':'';
 const ab=$('appbar');if(ab){const k=tab==='hub'&&st.view==='fav'?'fav':(tab==='hub'&&st.view==='scores')||tab==='live'||(tab==='hub'&&['events','champs'].includes(st.view))?'scores':sp==='all'&&tab==='hub'&&st.view==='news'?'home':'';
  ab.querySelectorAll('[data-ab]').forEach(x=>x.classList.toggle('on',x.dataset.ab===k))}}
function go(sport,view){
 if(sport==='nfl')view={help:'fstart',league:'fleague',draft:'fdraft',learn:'flearn',fnews:'news'}[view]||view;   // old links keep working
 if(sport==='nfl'){const v=(SEC.nfl.find(x=>x[0]===view)||SEC.nfl[0]);if(v[2]&&v[2].includes('/')){location.hash=v[2];return}if(v[2]){st.sport='nfl';document.body.dataset.sport='nfl';ROUTING=true;try{showTab(v[2])}finally{ROUTING=false}setHash(v[2],false);paint();return}}
 openHub(sport,view)}
function openHub(sport,view,opt={}){
 view=OLDV[view]||view;if(sport==='boxing'&&view==='headlines')view='news';if(sport==='soccer')sport=lastSoc();if(isSoc(sport))lsS('bfs_soc',sport);
 const vs=views(sport);let v=vs.find(x=>x[0]===view);if(!v||v[2]){if(v&&v[2]){go(sport,view);return}v=vs[0];view=v[0]}
 st.sport=sport;st.view=view;document.body.dataset.sport=sport;
 if(document.body.dataset.tab!=='hub'){ROUTING=true;try{showTab('hub')}finally{ROUTING=false}}
 bar();
 const name=sport==='all'?'All sports':SP[sport].n;
 $('hubhead').innerHTML=`<h1 class="hubtl">${sport==='all'?'':`<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[sport]||ICON.soccer}</svg>`}${E(name)}<span>${E(v[1])}</span></h1>`;
 setHash(`s/${sport}/${view}`,false);clearTimeout(st.timer);const req=++st.req;
 const body=$('hubbody');
 // a refresh (live scores, "More", a filter) keeps the page where it is: no "Loading", no jump back to the top
 const keep=!!opt.keep&&body.children.length>0,y=window.scrollY;
 if(!keep){body.innerHTML=window.BFSUI?BFSUI.skel():'<div class="bload">Loading…</div>'}
 const R=BFS.render[view]||(()=>window.BFSUI?BFSUI.skel():'<div class="bload">Loading…</div>');
 Promise.resolve(R(sport,req)).then(h=>{if(req!==st.req)return;if(typeof h==='string'){if(keep)body.style.minHeight=body.offsetHeight+'px';body.innerHTML=h}
  if(keep){window.scrollTo(0,y);requestAnimationFrame(()=>{body.style.minHeight='';window.scrollTo(0,y)})}else{window.scrollTo({top:0});requestAnimationFrame(()=>body.classList.remove('bfade'));body.classList.remove('vin');void body.offsetWidth;body.classList.add('vin');clearTimeout(body._vt);body._vt=setTimeout(()=>body.classList.remove('vin'),1200)}})
  .catch(e=>{console.warn(e);if(req===st.req)body.innerHTML=`<div class="panel">Something went wrong loading this page. <button class="ghost" onclick="BFS.refresh()">Try again</button></div>`})}
function refresh(){openHub(st.sport,st.view,{keep:true})}
function ov(html,cls=''){let o=$('bfsov');if(!o){o=document.createElement('div');o.id='bfsov';o.className='bfsov';o.innerHTML='<div class="bfsovbox" role="dialog" aria-modal="true"><button type="button" class="bfsx" aria-label="Close">×</button><div id="bfsovc"></div></div>';document.body.appendChild(o);
  o.addEventListener('click',e=>{if(e.target===o||e.target.closest('.bfsx'))closeOv()});addEventListener('keydown',e=>{if(e.key==='Escape'&&!o.hidden)closeOv()})}
 o.className='bfsov '+cls;$('bfsovc').innerHTML=html;o.hidden=false;document.body.classList.add('noscroll');o.querySelector('.bfsovbox').scrollTop=0;o.scrollTop=0}
// the same overlay again with newer numbers: it stays scrolled where it was (a game that updates itself while you read)
function ovAgain(html,cls){const o=$('bfsov'),b=o&&o.querySelector('.bfsovbox'),y=o?[o.scrollTop,b.scrollTop]:[0,0];ov(html,cls);const p=$('bfsov');p.scrollTop=y[0];p.querySelector('.bfsovbox').scrollTop=y[1]}
// two teams, one at a time: a switch with both teams on it and the side you picked under it. The pick is kept while the page is open, so an
// update never turns it back; a team you follow comes first. T: [{id, ab, n, logo (an address, or html), html}, ...]
const SIDE={};
function sides(key,sport,T){let k=SIDE[key];if(k==null){k=T.findIndex(t=>BFS.fav&&BFS.fav.has('t',`${sport}:${t.id}`));if(k<0)k=0}
 return `<div class="tsw" role="tablist" aria-label="Team">${T.map((t,i)=>`<button type="button" role="tab" data-side="${E(key)}|${i}" aria-selected="${i===k}" class="${i===k?'on':''}">${/^</.test(t.logo||'')?t.logo:logo(t.logo,t.ab)}<span><b class="hm2">${E(t.n||t.ab)}</b><b class="sm2">${E(t.s||t.ab||t.n)}</b></span></button>`).join('')}</div>${T.map((t,i)=>`<div data-sidep="${E(key)}|${i}"${i===k?'':' hidden'}>${t.html}</div>`).join('')}`}
document.addEventListener('click',e=>{const b=e.target.closest('[data-side]');if(!b)return;const [key,i]=b.dataset.side.split('|');SIDE[key]=+i;
 document.querySelectorAll('[data-side]').forEach(x=>{const [q,j]=x.dataset.side.split('|');if(q===key){x.classList.toggle('on',j===i);x.setAttribute('aria-selected',String(j===i))}});
 document.querySelectorAll('[data-sidep]').forEach(x=>{const [q,j]=x.dataset.sidep.split('|');if(q===key)x.hidden=j!==i})});
function hideOv(){const o=$('bfsov');if(!o||o.hidden)return false;o.hidden=true;document.body.classList.remove('noscroll');return true}
const OVR=/^(story|recap|wire|team|vs|g|fighter|search|pl|p)(\/|$)/;
function closeOv(){if(hideOv()&&OVR.test(location.hash.slice(1))){if(document.body.dataset.tab==='hub')setHash(`s/${st.sport}/${st.view}`,false);else setHash(document.body.dataset.tab||'',false)}}

// ------------------------------------------------------------------ router (called first by the page's own router)
const B_vs=(s,a,b)=>BFS.showVs(s,a,b);
function route(h){
 if(!OVR.test(h||''))hideOv();
 if(!h){if(st.sport==='nfl'&&document.body.dataset.tab&&document.body.dataset.tab!=='hub')return false;openHub('all','news');return true}
 const [k,a,b]=h.split('/'),inHub=()=>document.body.dataset.tab==='hub';
 // the community and the online games are gone (December 2026): their old links open the front page
 if(/^(community|post|u|tag|dm)$/.test(k)){openHub('all','news');return true}
 if(k==='s'&&(SP[a]||a==='all')){
  // back to the page already on screen (closing a story, a team or an article): keep it as it is, scrolled where it was
  const sp=a==='soccer'?lastSoc():a,vw=OLDV[b||'news']||b||'news';
  if(document.body.dataset.tab==='hub'&&st.sport===sp&&st.view===vw&&$('hubbody')&&$('hubbody').children.length){paint();return true}
  go(a,b||'news');return true}
 // one news feed per sport: the old NFL fantasy news page is the NFL news page, and a BFS NFL article opens over the
 // page you are on (or over NFL news when the link is opened on its own)
 if(k==='news'){if(!inHub())openHub('nfl','news');if(a==='a'&&b&&typeof openArticle==='function')openArticle(b,true);else setHash('s/nfl/news',false);return true}
 if(k==='story'){if(!inHub())openHub(st.sport==='nfl'?'all':st.sport,'news');setHash(h,false);BFS.showStory(a);return true}
 if((k==='recap'||k==='wire')&&SP[a]){if(!inHub())openHub(a,'news');setHash(h,false);BFS[k](a,b);return true}
 if(k==='team'&&SP[a]){if(!inHub())openHub(a,'power');setHash(h,false);BFS.showTeam(a,b);return true}
 if(k==='vs'&&SP[a]){if(!inHub())openHub(a,'power');setHash(h,false);B_vs(a,b,h.split('/')[3]);return true}
 if(k==='g'&&SP[a]){if(!inHub())openHub(a==='nfl'?'all':a,a==='nfl'?'news':'scores');setHash(h,false);BFS.showGame(a,b);return true}
 if(k==='fighter'){if(!inHub())openHub('mma','rankings');setHash(h,false);BFS.showFighter(a);return true}
 if(k==='search'){if(!inHub())openHub('all','news');setHash(h,false);BFS.search.results(decodeURIComponent(h.slice(7)));return true}
 st.sport='nfl';document.body.dataset.sport='nfl';bar();
 return false}
// ---- facts for Ask BFS (its AI may only use numbers that are in these lines)
const SPW={epl:/premier league|\bepl\b|english football/i,laliga:/la ?liga|spanish football/i,bund:/bundesliga|german football/i,seriea:/serie a|italian football/i,ligue1:/ligue 1|french football/i,mls:/\bmls\b|major league soccer/i,wnba:/\bwnba\b|women'?s (pro )?basketball/i,nba:/\bnba\b|(?<!women'?s )basketball/i,nhl:/\bnhl\b|hockey/i,mlb:/\bmlb\b|baseball/i,ncaaf:/college football|\bcfb\b|\bncaaf\b|bowl game|playoff/i,ncaam:/college (basketball|hoops)|\bcbb\b|\bncaam\b|march madness/i,nfl:/\bnfl\b/i,mma:/\bufc\b|\bmma\b/i};
function prefetch(){TEAMS.concat(['mma','boxing','stories','leaders','nba_fantasy','nhl_fantasy','mlb_fantasy']).forEach(k=>data(k).catch(()=>{}))}
function aiFacts(q){const lo=' '+String(q||'').toLowerCase()+' ',out=[];const f=v=>v==null?'n/a':(v>0?'+':'')+(+v).toFixed(1);
 TEAMS.forEach(k=>{const D=st.D[k];if(!D)return;const T=D.teams,u=k==='nhl'||isSoc(k)?'goals':k==='mlb'?'runs':'points',pc0=p=>p==null?'n/a':Math.round(p*100)+'%';
  const hit=D.order.filter(t=>{const m=T[t],names=[m.n,m.s].filter(Boolean).map(x=>x.toLowerCase());return names.some(n=>n.length>3&&lo.includes(' '+n+' ')||lo.includes(' '+n+"'")||lo.includes(' '+n+'?')||lo.includes(' '+n+'.')||lo.includes(' '+n+','))}).slice(0,4);
  const line=t=>{const m=T[t];const nx=(D.next||[]).find(g=>g.h===t||g.a===t);let g='';
   if(isSoc(k)){if(nx&&nx.pH!=null){const home=nx.h===t,o=home?nx.a:nx.h;g=` Next match: ${home?'vs':'at'} ${(T[o]||{}).n||o}, BFS chances win ${pc0(home?nx.pH:nx.pA)}, draw ${pc0(nx.pD)}, loss ${pc0(home?nx.pA:nx.pH)}.`}
    const eu=!(D.model&&D.model.mls),R=D.rules||{};
    return `${SP[k].n} (${D.slabel}${D.state==='off'?', season over':''}): ${m.n}, ${m.pos?'position '+m.pos+', ':''}${m.pts} points from ${m.gp} matches (W-D-L ${m.rec}), goal difference ${m.gd>0?'+':''}${m.gd}, form ${m.form||'n/a'}, BFS Power rank ${m.rk} of ${D.order.length}, Power ${f(m.P)} goals vs an average team, projected final points ${m.xpts!=null?Math.round(m.xpts):'n/a'}, ${eu?`chance to win the league ${pc0(m.p1)}, top ${R.top} ${pc0(m.ptop)}, relegation ${pc0(m.prel)}`:`Supporters' Shield ${pc0(m.p1)}, playoffs ${pc0(m.ppo)}`}.${g}`}if(nx&&nx.p!=null){const home=nx.h===t,o=home?nx.a:nx.h,p=home?nx.p:1-nx.p;g=` Next game: ${home?'vs':'at'} ${(T[o]||{}).n||o}, BFS win chance ${Math.round(p*100)}%.`}
   return `${SP[k].n} (${D.slabel}${D.state==='off'?', season over':''}): ${m.n}, BFS Power rank ${m.rk} of ${D.order.length}, Power ${f(m.P)} ${u} vs an average team (offense ${f(m.off)}, defense ${f(m.def)}), record ${m.rec}, last 10 ${m.l10||'n/a'}, streak ${m.strk||'n/a'}, margin per game ${f(m.mov)}, schedule faced ${f(m.sos)}.${g}`};
  hit.forEach(t=>out.push(line(t)));
  if(!hit.length&&SPW[k]&&SPW[k].test(lo))out.push(`${SP[k].n} BFS Power Rankings (${D.slabel}): `+D.order.slice(0,10).map(t=>`${T[t].rk}. ${T[t].n} (${T[t].rec}, ${f(T[t].P)})`).join('; ')+(D.acc&&D.acc.all&&D.acc.all.n?`. BFS picked ${D.acc.all.right} of ${D.acc.all.n} games right this season.`:''))});
 // players in any sport: fantasy pools (NBA, NHL, MLB) and the leaders and award races (every sport)
 const nm=n=>{const w=String(n||'').toLowerCase();if(w.length<5)return false;if(lo.includes(' '+w+' ')||lo.includes(' '+w+"'")||lo.includes(' '+w+'?')||lo.includes(' '+w+'.')||lo.includes(' '+w+','))return true;const last=w.split(' ').slice(1).join(' ');return last.length>4&&new RegExp('[ ]'+last.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+"(?=[ ?.,']|$)").test(lo)};
 const M=st.D.mma;if(M){const F=Object.values(M.fighters||{}).filter(x=>x.n&&nm(x.n)).slice(0,3);
  F.forEach(x=>out.push(`UFC: ${x.n}, record ${x.rec||'n/a'}, BFS rating ${Math.round(x.elo)}, UFC record ${x.w}-${x.l}, ${x.wc||''}, last fight ${x.last||'n/a'}.`));
  if(!F.length&&SPW.mma.test(lo)&&(M.upcoming||[])[0]){const e=M.upcoming[0];out.push(`Next UFC event: ${e.name}. `+e.bouts.slice(0,5).map(b=>`${(M.fighters[b.a]||{}).n} vs ${(M.fighters[b.b]||{}).n}: BFS gives ${(M.fighters[b.a]||{}).n} ${Math.round((b.p||.5)*100)}%`).join('; '))}}
 let np=0;['nba','nhl','mlb'].forEach(k=>{const F=st.D[k+'_fantasy'];if(!F||np>=4)return;F.players.filter(p=>nm(p.n)).slice(0,3).forEach(p=>{np++;
  out.push(`${SP[k].n} player: ${p.n} (${p.tm||''}, ${(p.el&&p.el.length?p.el:[p.pos]).join('/')})${p.inj?', injury: '+String(p.inj).replace(/_/g,' ').toLowerCase():''}. Fantasy (ESPN default points): BFS projection ${(+p.fp||0).toFixed(1)} a game, season ${p.fp_s!=null?p.fp_s.toFixed(1):'n/a'}, last 15 days ${p.fp_l15!=null?p.fp_l15.toFixed(1):'n/a'}, ${p.gp||0} games, BFS value rank ${p.rk_p||'n/a'} (points) / ${p.rk_c||'n/a'} (categories), rostered ${p.own!=null?Math.round(p.own)+'%':'n/a'}. Season per game: ${Object.entries(p.season||{}).slice(0,10).map(([a,v])=>a+' '+(typeof v==='number'?(+v).toFixed(v<1&&v>0?3:1):v)).join(', ')}.`)})});
 const LD=st.D.leaders;if(LD&&LD.sports){const awq=/mvp|award|race|trophy|rookie|roy|dpoy|defensive player|sixth|most improved|hart|vezina|norris|calder|art ross|richard|golden boot|top scorer|heisman|cy young|player of the year|leader|leads|leading/i.test(lo);
  const AWS={ncaaf:/heisman|maxwell|biletnikoff/,mlb:/cy young|al mvp|nl mvp/,nhl:/hart|art ross|rocket richard|vezina|norris|calder/,ncaam:/naismith|wooden|college basketball player of the year/,epl:/golden boot/};
  Object.entries(LD.sports).forEach(([k,X])=>{const sw=SPW[k]&&SPW[k].test(lo)||AWS[k]&&AWS[k].test(lo);(X.awards||[]).forEach(a=>{const rows=a.rows||[],hit=rows.findIndex(r=>nm(r.n));
   if(hit>=0)out.push(`${(SP[k]||{}).n||k} ${a.n} (${a.season||''}${a.final?', final':''}): ${rows[hit].n} is No. ${hit+1}, ${rows[hit].line||''}, ${rows[hit].place?`the No. ${rows[hit].place} ${rows[hit].grp} season since ${rows[hit].since}, grade `:rows[hit].p!=null?'chance to win ':''}${rows[hit].dv}.`);
   if(awq&&sw){if(a.winners)out.push(`${(SP[k]||{}).n||k} ${a.n}: `+a.winners.map(w=>`${w.n}: ${w.w} (${w.tm})${w.line?', '+w.line:''}`).join('; '));
    else out.push(`${(SP[k]||{}).n||k} ${a.n} (${a.season||''}${a.final?', final':''}${a.won?', won by '+a.won.w:''}): `+rows.slice(0,5).map((r,i)=>`${i+1}. ${r.n} (${r.tm||''}) ${r.line||''}, ${a.score||'score'} ${r.dv}`).join('; ')+(a.acc?' '+a.acc:''))}});
   if(sw&&/leader|leads|leading|most |top /.test(lo))(X.cats||[]).slice(0,8).forEach(c=>out.push(`${(SP[k]||{}).n||k} leaders, ${c.n}: `+c.rows.slice(0,3).map((r,i)=>`${i+1}. ${r.n} (${r.tm||''}) ${r.dv||r.v}`).join('; ')));
   (X.cats||[]).forEach(c=>{const i=c.rows.findIndex(r=>nm(r.n));if(i>=0&&out.length<40)out.push(`${(SP[k]||{}).n||k} ${c.n}: ${c.rows[i].n} ranks ${i+1} (${c.rows[i].dv||c.rows[i].v}).`)})})}
 const S=st.D.stories;if(S&&S.stories){const words=lo.split(/[^a-z0-9']+/).filter(w=>w.length>3);const hits=S.stories.filter(s=>words.filter(w=>(s.title+' '+(s.dek||'')).toLowerCase().includes(w)).length>=2).slice(0,2);
  hits.forEach(s=>out.push(`BFS story (${(SP[s.sport]||{}).n||s.sport}, ${new Date(s.first||s.at).toDateString()}): "${s.title}". ${s.dek||''} ${(s.blocks||[]).filter(b=>b.p&&!b.x).slice(0,2).map(b=>b.p.replace(/\*\*/g,'')).join(' ')}`.slice(0,900)))}
 return out.join('\n')}
return {SP,ORDER,TEAMS,SOC,isSoc,lastSoc,bfsOdds3,odds3Bar,SEC,st,data,scoreboard,headlines,bfsOdds,strongPick,STRONG,winP,gameCard,chip,logo,etDay,addDays,niceDay,bar,paint,go,openHub,refresh,ov,ovAgain,sides,closeOv,route,render:{},pctS,tid,views,prefetch,aiFacts,ICON,
 showStory(){},showTeam(){},showGame(){},showFighter(){},search:{open(){},results(){}}};   // the show* functions are filled in by bfs_views.js, search by bfs_news.js
})();

window.BFS=BFS;
// the installable app: a service worker (offline copy of the last page and data) and an "Install BFS" button where the
// browser offers one; iPhones and iPads install from Safari's Share menu, so they get the steps instead
(()=>{if('serviceWorker' in navigator&&location.protocol==='https:')addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(e=>console.warn('BFS app',e)));
 let ask=null;const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 const ios=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 function place(){if(standalone()||document.getElementById('instapp'))return;const f=document.querySelector('.foot .fin');if(!f||(!ask&&!ios))return;
  const d=document.createElement('div');d.id='instapp';d.className='instapp';d.innerHTML='<b>Get the BFS app</b><p>Install BFS on your home screen: it opens full screen, and still shows the last scores you saw when you are offline.</p><button type="button" class="btn">Install BFS</button>';
  f.prepend(d);d.querySelector('button').onclick=async()=>{if(ask){ask.prompt();try{await ask.userChoice}catch(e){}ask=null;d.remove()}
   else BFS.ov('<h2>Install BFS on your iPhone or iPad</h2><ol class="insto"><li>Open this page in <b>Safari</b>.</li><li>Tap the <b>Share</b> button (the square with an arrow).</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol><p class="bmut">BFS then opens from its own icon, full screen.</p>')}}
 addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;place()});addEventListener('appinstalled',()=>{const d=document.getElementById('instapp');if(d)d.remove()});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(place,500));else setTimeout(place,500)})();

/* BFS pages: Scores, Power Rankings (with each sport's own formula explained), Standings, Fantasy, UFC, Boxing, and the
   team, game, story and fighter pages. Numbers come from data/*.json (the data job) and ESPN's public API; this file
   only lays them out. The home page, each sport's News page and search are in bfs_news.js. */
(()=>{
const B=BFS,SP=B.SP,E=BFSC.esc,st=B.st,$=id=>document.getElementById(id);
const f1=(v,d=1)=>v==null?'–':BFSC.fmt(v,d),sg=BFSC.sgn,pc=p=>p==null?'–':Math.round(p*100)+'%';
const ago=iso=>{const m=(Date.now()-new Date(iso))/6e4;return m<60?Math.max(1,Math.round(m))+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'};
const unit=s=>({nhl:'goals',mlb:'runs'})[s]||'points';
const hs=(sport,id)=>`https://a.espncdn.com/i/headshots/${SP[sport].hs}/players/full/${id}.png`;
const face=(src,n)=>`<span class="bface"><img src="${E(src)}" alt="" loading="lazy" onerror="this.remove()"><i>${E((n||'?').split(' ').map(x=>x[0]).join('').slice(0,2))}</i></span>`;
const md=t=>E(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>');
const live=fn=>{clearTimeout(st.timer);const req=st.req;st.timer=setTimeout(()=>{if(req===st.req&&!document.hidden&&document.body.dataset.tab==='hub')fn()},30000)};
const ord=n=>n+(n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'})[n%10]||'th');
function tName(D,id,long){const t=(D&&D.teams||{})[id]||{};return (long?t.n:t.s)||t.n||t.ab||id}
function tLogo(D,id){const t=(D&&D.teams||{})[id]||{};return B.logo(t.logo,t.ab)}
function offNote(D,sport){return D&&D.state==='off'?`<div class="bxnote">The ${E(SP[sport].n)} season is over: these are the final ${E(D.slabel)} numbers. Everything switches to the new season by itself when its first games are played.</div>`:''}
const head=(t,sub)=>`<div class="bday"><h2>${t}</h2>${sub?`<span class="bmut">${sub}</span>`:''}</div>`;

// ---------------------------------------------------------------- Scores: one sport, any day; or every sport today
function dayNav(day){return `<div class="bdaynav"><button class="ghost" data-d="-1" aria-label="Previous day">‹</button><div class="bdays">${[-2,-1,0,1,2].map(k=>{const d=B.addDays(day,k);return `<button class="${k?'':'on'}" data-d="${k}">${k===0&&d===B.etDay()?'Today':E(B.niceDay(d))}</button>`}).join('')}</div><button class="ghost" data-d="1" aria-label="Next day">›</button>${day!==B.etDay()?'<button class="ghost bdtoday" data-d="0t">Today</button>':''}</div>`}
function wireDays(){setTimeout(()=>document.querySelectorAll('#hubbody .bdaynav [data-d]').forEach(b=>b.onclick=()=>{const k=b.dataset.d;st.day=k==='0t'?B.etDay():B.addDays(st.day,+k);B.refresh()}),0)}
// a league you open or close on the scores page stays that way while the scores refresh
document.addEventListener('toggle',e=>{const d=e.target;if(d&&d.matches&&d.matches('details.bfold[data-lg]'))(st.fold||(st.fold={}))[d.dataset.lg]=d.open},true);
B.render.scores=async sport=>{
 if(sport==='all'){
  st.day=st.day||B.etDay();let lost=0;const day=st.day,list=['nfl','nba','nhl','ncaaf','ncaam','mlb','epl','laliga','bund','seriea','ligue1','ucl','mls','wnba','mma'];
  const [boards,datas]=await Promise.all([Promise.all(list.map(s=>B.scoreboard(s,day).catch(()=>{lost++;return []}))),Promise.all(list.map(s=>s==='mma'||!SP[s].team?null:B.data(s)))]);
  wireDays();let html=head(day===B.etDay()?`Today · ${E(B.niceDay(day))}`:E(B.niceDay(day)),'Live scores from ESPN · BFS win chances from BFS Power · tap a league to open or close it')+dayNav(day)+'<!--f-->',anyLive=false,n=0,nsec=0;
  list.forEach((s,i)=>{let G=boards[i]||[];if(!G.length)return;const D=datas[i];
   if(SP[s].coll){const top=new Set((D&&D.order||[]).slice(0,s==='ncaam'?40:30));const f=G.filter(g=>g.h&&g.a&&(g.h.rank||g.a.rank||top.has(g.h.id)||top.has(g.a.id)));G=f.length?f:G.slice(0,12)}
   G=pickG(s,G,D);if(!G.length)return;
   if(G.some(g=>g.state==='in'))anyLive=true;n+=G.length;
   const more=s==='mma'?'events':'scores';
   const lv=G.filter(g=>g.state==='in').length,F=st.fold||(st.fold={}),open=F[s]!=null?F[s]:(lv>0||nsec<2);nsec++;
   html+=`<details class="bsec bfold" data-lg="${s}"${open?' open':''}><summary class="bsech"><h3>${E(SP[s].n)} <small class="bmut">${G.length} game${G.length>1?'s':''}${lv?` · <b class="lv">${lv} live</b>`:''}</small></h3><a class="bmore" href="${s==='nfl'?'#live':`#s/${s}/${more}`}">All ${E(SP[s].s||SP[s].n)} →</a></summary><div class="sglist">${G.slice(0,s==='ncaam'?16:24).map(g=>B.gameCard(s,g,D)).join('')}</div></details>`});
  html=html.replace('<!--f-->',filtBar());if(!n)html+=`<div class="panel">${lost===list.length?`ESPN's scores did not load. <button class="ghost" onclick="BFS.refresh()">Try again</button>`:st.sf?'No games match that right now.':"No games on ESPN's schedule on this day."}</div>`;
  if(anyLive)live(()=>B.render.scores('all').then(h=>{if(document.body.dataset.tab==='hub'&&st.view==='scores'&&st.sport==='all')$('hubbody').innerHTML=h}));
  return html}
 st.day=st.day||B.etDay();const day=st.day;
 const [G,D]=await Promise.all([B.scoreboard(sport,day).catch(e=>({err:e})),B.data(sport)]);
 wireDays();const nav=dayNav(day);
 if(G&&G.err)return nav+`<div class="panel">ESPN's scoreboard did not load. <button class="ghost" onclick="BFS.refresh()">Try again</button></div>`;
 let list=G;if(SP[sport].coll&&st.top25!==false){const top=new Set((D&&D.order||[]).slice(0,25));list=G.filter(g=>g.h&&g.a&&(g.h.rank||g.a.rank||top.has(g.h.id)||top.has(g.a.id)))}
 const all0=list.length;list=pickG(sport,list,D);
 const tog=SP[sport].coll?`<div class="pills btog"><button class="${st.top25!==false?'on':''}" onclick="BFSV.top25(true)">Ranked teams</button><button class="${st.top25===false?'on':''}" onclick="BFSV.top25(false)">All ${G.length} games</button></div>`:'';
 if(G.some(g=>g.state==='in'))live(B.refresh);
 const acc=D&&D.acc&&D.acc.all;
 return nav+tog+(all0?filtBar():'')+(list.length?`<div class="sglist">${list.map(g=>B.gameCard(sport,g,D)).join('')}</div>`:`<div class="panel">No ${E(SP[sport].n)} games${SP[sport].coll&&st.top25!==false&&G.length?' with ranked teams':''}${all0?' match that':' on this day'}.</div>`)
  +(acc&&acc.n?`<p class="bmut bfoot">BFS picks this season: <b>${acc.right}-${acc.n-acc.right}</b> (${acc.pct}%)${D.acc.strong&&D.acc.strong.n?`, Strong Picks <b>${D.acc.strong.right}-${D.acc.strong.n-D.acc.strong.right}</b> (${D.acc.strong.pct}%)`:''}, each using only what was known before the game. <a href="#s/${sport}/power">How BFS Power works →</a></p>`:'')};
// filters on every scores page, and "best games first": how even BFS thinks the game is, and how good the two teams are
const FAVT=s=>{try{return new Set((JSON.parse(localStorage.getItem('bfs_fav')||'{}').t||[]).filter(k=>k.startsWith(s+':')).map(k=>k.slice(s.length+1)))}catch(e){return new Set()}};
function good(sport,g,D){if(!g.h||!g.a||!D||!D.order)return 0;const n=D.order.length,q=t=>{const m=D.teams[t.id];return m&&m.rk?1-(m.rk-1)/n:0};let c=0;const o=B.isSoc(sport)?B.bfsOdds3(sport,g,D):null,p=o?null:B.bfsOdds(sport,g,D);if(o)c=1-Math.abs(o.h-o.a);else if(p!=null)c=1-Math.abs(2*p-1);return .5*c+.5*(q(g.h)+q(g.a))/2}
function pickG(sport,G,D){const f=st.sf||'',fv=f==='mine'?FAVT(sport):null;
 const L=G.filter(g=>f==='live'?g.state==='in':f==='pre'?g.state==='pre':f==='post'?g.state==='post':f==='mine'?!!(g.h&&g.a&&(fv.has(String(g.h.id))||fv.has(String(g.a.id)))):f==='strong'?B.strongPick(sport,g,D):true),o=g=>g.state==='in'?0:g.state==='pre'?1:2;
 return L.slice().sort((a,b)=>st.ss==='best'?good(sport,b,D)-good(sport,a,D):o(a)-o(b)||new Date(a.date)-new Date(b.date))}
const filtBar=()=>`<div class="scf"><div class="pills">${[['','All'],['live','Live'],['pre','Coming up'],['post','Final'],['mine','My teams'],['strong','Strong Picks']].map(([k,l])=>`<button type="button" class="${(st.sf||'')===k?'on':''}" onclick="BFSV.f('${k}')">${l}</button>`).join('')}</div><button type="button" class="ghost${st.ss==='best'?' on':''}" aria-pressed="${st.ss==='best'}" title="The most even games between the strongest teams, by BFS's numbers" onclick="BFSV.s()">Best games first</button></div>${st.sf==='mine'?'<p class="bmut">Your teams are the ones you gave a star on their team page.</p>':st.sf==='strong'?`<p class="bmut">BFS's surest picks. On past seasons, picks this sure were right at least three times in four; some still lose.</p>`:''}`;
window.BFSV={f(v){st.sf=v;B.refresh()},s(){st.ss=st.ss==='best'?'':'best';B.refresh()},top25(v){st.top25=v;B.refresh()}};

// ---------------------------------------------------------------- Power Rankings: each sport's own formula, explained
const LEAGUE={nfl:'NFL',nba:'NBA',nhl:'NHL',mlb:'MLB',wnba:'WNBA',ncaaf:'FBS college football',ncaam:'Division I college basketball'};
function formula(sport,D){
 const M=D.model||{},w=M.w||{},rp=M.rp||{},el=M.elo||{},u=unit(sport),s=M.s||1;
 const cap=rp.cap>=40?'every point of margin counts the same (tests found no gain from shrinking blowouts in this sport)':`margins are squeezed past about ${f1(rp.cap,1)} ${u}, so running up the score counts little more than a comfortable win`;
 const half=rp.half>=400?'games count close to evenly through the season':`a game ${Math.round(rp.half)} days old counts half as much as tonight's`;
 const ridge=`<li><b>The BFS rating</b>: a regression of every game's scoring margin on the two teams plus a home edge. ${cap}${rp.win_w?`; a win also earns ${f1(rp.win_w,2)} ${u}, because winning close games is partly skill`:''}; ${half}; last season counts ${Math.round((rp.carry||0)*100)}% as much as this one, so early-season numbers do not swing wildly.</li>`;
 const elo=`<li><b>An Elo rating</b> (the system chess uses, as FiveThirtyEight adapted it for sports, K = ${el.K}): every result moves both teams by how surprising it was, scaled by the margin; each new season starts ${Math.round((el.revert||0)*100)}% of the way back to average.</li>`;
 const toP=v=>f1(v/s,2);
 const c=M.c||[];
 let comps='',note='';
 const ro=M.ro,RT=ro&&ro.test||{},pc=v=>(v*100).toFixed(1)+'%',gain=()=>{const n=RT.game||RT.roster;return `Tested on ${n.games.toLocaleString()} games from ${ro.seasons[0]} to ${ro.seasons[1]}, ${pc(RT.before.picked)===pc(n.picked)?'the win chances got a little sharper':`picks went from ${pc(RT.before.picked)} to ${pc(n.picked)} right`} (log loss ${RT.before.logloss.toFixed(4)} to ${n.logloss.toFixed(4)}).`};
 if(sport==='nfl'){
  comps=ridge+elo+`<li><b>A market rating</b>: the same kind of regression run on every earlier game's closing point spread instead of its score, so BFS knows how the betting market has priced each team lately. Testing showed it carries information the scores alone miss (injuries, quarterback changes).</li>`;
  if(ro)note=`<p><b>Who can play:</b> for a game without a betting line yet, the chance also counts the lineup. Every position is rated by the players likely to be on the field (BFS's player ratings, weighted by their share of the snaps), players on injured reserve or ruled out are left out, and each player's <b>hidden impact</b> goes in too: how much better his team's passes and runs go with him on the field once everybody's own numbers are taken out. That is where the double teams a receiver draws, or the blocks a tackle takes on, show up. ${gain()} The ranking itself doesn't use it: a team's results already hold what its players do for each other, and adding it didn't call the rest of a season any better.</p>`;}
 else if(sport==='nhl'){comps=ridge+elo+`<li><b>A shot rating</b>: the same regression on each game's shots-on-goal margin. Over a few weeks, goals carry a lot of luck (hot goalies, shooting streaks); shots show who is really controlling games, so they predict the next games better. A shootout win counts as a quarter-goal margin.</li>`+(ro?`<li><b>A roster rating</b>: what each skater has been worth per 60 minutes over the last seasons (the chances his team makes and gives up at five-on-five because he is on the ice, whether he touches the puck or not, plus finishing, passing and the power play) and what each goalie has saved, averaged by who has been playing.</li>`:'')}
 else if(sport==='mlb'){comps=elo+(w.a?ridge:'')+(ro?`<li><b>A roster rating</b>: how many runs per plate appearance better than average the hitters, the bullpen and the starters are, each weighted by how much he has played lately. A result counts half as much after 250 days, and players with few chances are pulled toward average.</li>`:'');note=`<p><b>Baseball is different:</b> one game says little about a team, which is why even the best teams lose 60 times a season. In testing, a regression on run margins added nothing once Elo was in, so BFS leaves it out.</p>`+(ro?`<p><b>Tonight's starters:</b> once both starting pitchers are named, BFS uses those two in place of each team's average starter. ${gain()} The rankings also matched the rest of each season a little better with the roster counted (${RT.roster.rank_acc.toFixed(3)} against ${RT.before.rank_acc.toFixed(3)}).</p>`:'')}
 else if(sport==='ncaam'){comps=ridge+elo;note=`<p><b>College hoops:</b> the margin regression does most of the work. With 360-plus teams who mostly play their own conference, it is the best way to compare teams who never meet. Two things are special to college. Games against schools outside Division I are left out of the ratings: those schools show up once or twice a season, so nothing real can be learned from them, and beating one by 40 used to lift a team's rating. And the home edge starts larger and shrinks as the season goes on, because so many early home games are mismatches.</p>`+(ro?`<p><b>Who is on the team:</b> game chances also count the roster: every player's level from past seasons, averaged by who has been getting the minutes and moved by how he plays this season. That helps most in November, when transfers and returning stars matter more than a handful of results. ${gain()} It didn't make the ranking itself better, so the ranking stays on results.</p>`:'')}
 else if(sport==='ncaaf'){comps=ridge;note=`<p><b>College football:</b> the margin regression does all the work. Elo and rest days were tested and added nothing, so they're out. Lower-division schools are rated too, from their own full schedules, so a blowout of a weak team counts for what it is. The home edge starts larger and shrinks as the season goes on, because so many early home games are mismatches.</p>`}
 else if(sport==='wnba'){comps=ridge+elo+(ro?`<li><b>A roster rating</b>: every player's level from past seasons, averaged by who has been getting the minutes. (For game chances the level also moves with this season: her box score and her team's margin with her on the floor.) In a short season it catches up with trades and returning stars much faster than results do.</li>`:'');if(ro)note=`<p><b>Who is out:</b> when a regular (15+ minutes a game) is out, BFS works out how much weaker the team is without her. ${gain()} With the roster rating, the rankings also matched how the rest of each season went much better (${RT.roster.rank_acc.toFixed(3)} against ${RT.before.rank_acc.toFixed(3)}).</p>`;else{const TM=(M.test&&M.test.methods)||{},el2=TM.Elo,fn=TM['BFS Power (final)'];
  note=el2&&fn?`<p><b>The WNBA:</b> with only ${(D.order||[]).length} teams and a short season, the test was close. On ${fn.games.toLocaleString()} games from ${M.test.seasons[0]}–${M.test.seasons[1]}, Elo alone picked ${(el2.picked*100).toFixed(1)}% right (log loss ${el2.logloss.toFixed(4)}) and BFS Power ${(fn.picked*100).toFixed(1)}% (${fn.logloss.toFixed(4)}), a near tie, but BFS Power ranked teams better against how the rest of each season went (${fn.rank_acc.toFixed(3)} against ${el2.rank_acc.toFixed(3)}), so the site uses it.</p>`:''}}
 else if(sport==='nba'){comps=ridge+elo;note=ro?`<p><b>Who is on the floor:</b> game chances also count the roster: every player's level, averaged by who has been getting the minutes. The level starts from his past seasons and moves with this one: his box score, and his team's margin while he is on the floor, which catches what no box score counts (screens, spacing, the defenders he draws, the shots he takes away). When a regular (15+ minutes a game) is listed as out, BFS works out how much weaker the team is without him. ${gain()} Players listed day-to-day aren't counted out until they are ruled out. The ranking itself stays on results: adding the roster didn't make it any better at saying who wins the rest of the season.</p>`:''}
 else comps=ridge+elo;
 if(sport==='nhl'&&ro)note=(note||'')+`<p><b>Who is out:</b> for each game coming up, BFS checks ESPN's injury report and works out how much weaker a team's skaters are without the ones listed as out. ${gain()} With the roster rating, the rankings also matched how the rest of each season went better (${RT.game.rank_acc.toFixed(3)} against ${RT.before.rank_acc.toFixed(3)}). Tonight's starting goalie isn't counted: he is announced too late.</p>`;
 else if(sport==='nhl')note=(note||'')+`<p><b>Who is out:</b> for each game coming up, BFS checks ESPN's injury report: every regular skater listed as out (60% of his team's games, 12+ minutes a game) takes his average Game Score (goals, assists, shots, blocks, penalties and plus-minus, weighted as in Dom Luszczyszyn's hockey Game Score) off his team's chances. Tested on 2012–2019 and checked on 2022–2026, it helped a little but reliably: log loss 0.6665 → 0.6647 and 58.7% → 59.4% picked right on top of Elo. Starting goalies are not counted: they are announced too late, and backups did not test as a reliable signal.</p>`;
 const rest=sport==='ncaaf'?'':sport==='nfl'?`Rest: the difference in days off between the teams (a week off helps).`:`Rest: back-to-backs${c[0]!=null?` (worth ${toP(Math.abs(c[0]))} ${u} against a rested team)`:''} and extra days off${c[1]!=null?` (${toP(Math.abs(c[1]))} ${u} a day, up to 4)`:''}.`;
 const parts=(w.a?[`${f1(w.a,4)} × BFS rating`]:[]).concat(w.b?[`${f1(w.b,4)} × Elo gap ÷ 25`]:[],w.k?[`${f1(w.k,4)} × ${{shots:'shot rating',roster:'roster rating'}[M.aux]||'market rating'}`]:[],sport==='nhl'&&ro?['roster rating']:[]);
 return `<p><b>BFS ${E(SP[sport].s||SP[sport].n)} Power</b> is how many ${u} better than an average ${E(LEAGUE[sport])} team a team is on a neutral field. It is built from:</p><ol>${comps}</ol>
 <p>The weights come from a logistic regression on past seasons (in every test below, a season was only ever predicted with weights from earlier seasons): Power = (${parts.join(' + ')}) ÷ ${f1(s,4)}. ${ro&&M.aux!=='roster'&&sport!=='nhl'?'Before the roster is counted, a':'A'} game's win chance is 1 / (1 + e<sup>−z</sup>) with z = ${f1(s,4)} × (Power gap + home edge of ${f1(M.hfa,2)} ${u}${SP[sport].coll?' today':''})${rest?' plus rest':''}. ${M.bend?`Then a small correction, z − ${f1(1-M.bend[0],2)}z + ${f1(M.bend[1],3)}z³ (steady past a 95% favorite), because college favorites up to about 80% have won a little less often than the formula says. `:''}At a neutral site there's no home edge at all. ${rest}</p>${note}${M.lines?lineNote(sport,M.lines):''}`}
// how a game's betting line joins BFS's own number, and what a Strong Pick is (research/lines_bt.py)
const yrs=L=>L.seasons[2]>1?`${L.seasons[2]} seasons (${L.seasons[0]} to ${L.seasons[1]})`:`the ${L.seasons[0]} season`;
function lineNote(sport,L){const t=L.test,pc=v=>(v*100).toFixed(1)+'%',only=!Object.keys(L.w).some(k=>!/^(S|home1)$/.test(k));
 return `<p><b>When a game has a betting line</b>, BFS's win chance starts from the line and ${only?'nothing else: in testing, none of BFS\'s own numbers made the line any better in this sport':'adds the parts of its own rating that made the line better in testing'}. Tested on ${t.bfs.games.toLocaleString()} games from ${yrs(L)}, each season predicted with weights fitted on the others: ${pc(t.none.picked)} picked right without the line, ${pc(t.line.picked)} with the line alone and ${pc(t.bfs.picked)} the way BFS does it now. A line only counts while the game hasn't started, and the rankings never use tonight's line.</p>
 <p><b>Strong Picks:</b> nobody can pick three of every four games in every sport, because close games are close to coin flips. So BFS marks the ones it can: a game gets a Strong Pick badge when BFS's chance is at least ${Math.round(L.strong.at*100)}%${L.strong_no.at!==L.strong.at?` (${Math.round(L.strong_no.at*100)}% without a line)`:''}. Over past seasons those picks were right <b>${pc(L.strong.right)}</b> of the time (${L.strong.games.toLocaleString()} games).</p>`}
// the game picks season by season: every season BFS has games for, up to ten
function lineTab(L){const pc=v=>v==null?'–':(v*100).toFixed(1)+'%',Y=[...new Set([...Object.keys(L.by_season),...Object.keys(L.by_season_no)])].sort().reverse(),sp=y=>{const x=L.strong.by_season[y]||L.strong_no.by_season[y];return x&&x[1]?`${pc(x[0])} <small class="bmut">of ${x[1].toLocaleString()}</small>`:'–'};
 return `<h4>Game picks, season by season</h4><div class="btw"><table class="bxt"><thead><tr><th>Season</th><th>Without lines</th><th>With lines</th><th>Strong Picks</th></tr></thead><tbody>${Y.map(y=>`<tr><td>${E(y)}</td><td>${pc(L.by_season_no[y])}</td><td>${pc(L.by_season[y])}</td><td>${sp(y)}</td></tr>`).join('')}</tbody></table></div><p class="bmut">Every season was predicted by weights fitted on the other seasons. A dash means BFS has no open record of that season's lines${L.seasons[2]<10?'; the Strong Picks of those seasons are the ones BFS would have made without them':''}.</p>`}
function accBox(sport,D){
 const T=D.model&&D.model.test,a=D.acc||{};const M=T&&T.methods||{};const names=Object.keys(M);
 const row=(k,m,me)=>`<tr class="${me?'bxme':''}"><td>${E(k)}</td><td>${m.picked!=null?(m.picked*100).toFixed(1)+'%':'–'}${m.bfs_same!=null?` <small class="bmut">(${m.games.toLocaleString()} games with a ranked team; BFS: ${(m.bfs_same*100).toFixed(1)}%)</small>`:''}</td><td>${m.logloss!=null?m.logloss.toFixed(3):'–'}</td><td class="hm">${m.rank_acc!=null?m.rank_acc.toFixed(3):'–'}</td></tr>`;
 const aux=D.model&&D.model.aux,X=(D.model&&D.model.extra)||{},ro=D.model&&D.model.ro,RT=ro&&ro.test;
 let rows=names.map(k=>row(k==='BFS Power (final)'?(aux?'BFS Power without the '+(aux==='shots'?'shot':aux==='roster'?'roster':'market')+' rating':'BFS Power'):k,M[k],/BFS/.test(k)&&!aux&&!RT)).join('');
 if(aux==='shots'&&X['BFS + shot rating'])rows+=row('BFS Power with the shot rating (used now)',X['BFS + shot rating'],1);
 if(aux==='market'&&X['BFS + market rating'])rows+=row('BFS Power with the market rating (used now)',X['BFS + market rating'],1);
 if(RT){const k=Object.assign({},RT.roster,RT.game||{});delete k.rank_acc;rows+=row(aux==='roster'?'BFS Power with the roster rating (used now)':'BFS game picks with the roster (used now)',k,1)}
 return `<details class="panel bexp"><summary><b>How BFS ${E(SP[sport].s||SP[sport].n)} Power works, and how accurate it is</b></summary>
 ${formula(sport,D)}
 ${T&&T.seasons?`<p>Tested on the ${T.seasons[0]}–${T.seasons[1]} seasons, every game predicted from earlier games only. Lower log loss is better (it punishes confident misses). Ranking accuracy: how well each method's ranking matched each team's scoring margin over the rest of the season (1 = perfect).${SP[sport].coll?' In college, raw margins over the rest of a season depend a lot on each conference\'s schedule, so that measure says less there than the game-by-game test.':''}</p>
 <div class="btw"><table class="bxt"><thead><tr><th>Method</th><th>Picked right</th><th>Log loss</th><th class="hm">Ranking accuracy</th></tr></thead><tbody>${rows}</tbody></table></div>`:''}
 ${aux==='shots'&&X['BFS + shot rating']?`<p class="bmut">The shot rating was tested on the same ${X['BFS + shot rating'].games.toLocaleString()} games (2022–2026): log loss ${X['BFS (rating + Elo + rest)'].logloss.toFixed(4)} without it, ${X['BFS + shot rating'].logloss.toFixed(4)} with it.</p>`:''}
 ${D.model&&D.model.lines?lineTab(D.model.lines):''}
 ${a.all&&a.all.n?`<p>This season so far: <b>${a.all.right} of ${a.all.n}</b> games picked right (${a.all.pct}%), log loss ${a.all.ll}. Last 7 days: ${a.d7&&a.d7.n?`${a.d7.right} of ${a.d7.n}`:'no games'}.${a.strong&&a.strong.n?` Strong Picks: <b>${a.strong.right} of ${a.strong.n}</b> (${a.strong.pct}%).`:''}</p>`:''}</details>`}
B.render.power=async sport=>{
 if(sport==='all'){const L=B.TEAMS;const Ds=await Promise.all(L.map(s=>B.data(s)));
  return `${head('Power Rankings','The ten best teams in every league, by BFS Power')}<div class="bgrid2">${L.map((s,i)=>{const D=Ds[i];if(!D)return '';return `<div class="panel"><h3><a href="#s/${s}/power">${E(SP[s].n)}</a> <small class="bmut">${E(D.slabel)}${D.state==='off'?' final':''}</small></h3><ol class="bmini">${D.order.slice(0,10).map(t=>{const m=D.teams[t];return `<li><a href="#team/${s}/${E(t)}">${tLogo(D,t)}<span>${E(tName(D,t))}</span><small>${E(m.rec)}</small><b>${sg(m.P)}</b></a></li>`}).join('')}</ol><a class="bmore" href="#s/${s}/power">Full rankings →</a></div>`}).join('')}</div>`}
 const D=await B.data(sport);if(!D)return '<div class="panel">The rankings are not available right now.</div>';
 const ap=D.polls&&(D.polls['AP Top 25']||Object.values(D.polls)[0])||null;
 const confs=[...new Set(D.order.map(t=>D.teams[t].conf).filter(Boolean))].sort();
 const q=(st.pq||'').toLowerCase(),cf=st.pconf||'';
 const rows=D.order.filter(t=>{const m=D.teams[t];return (!q||(m.n||'').toLowerCase().includes(q))&&(!cf||m.conf===cf)}).slice(0,SP[sport].coll&&!q&&!cf?100:400).map(t=>{const m=D.teams[t],ch=m.rk7?m.rk7-m.rk:0;
  return `<tr><td class="bxr">${m.rk}<i class="bch ${ch>0?'bxup':ch<0?'bxdn':''}">${ch>0?'▲'+ch:ch<0?'▼'+(-ch):''}</i></td><td class="btm"><a href="#team/${sport}/${E(t)}">${tLogo(D,t)}<span><b class="hm2">${E(m.n||m.ab)}</b><b class="sm2">${E(m.s||m.n||m.ab)}</b>${m.conf?`<small>${E(m.conf)}</small>`:''}</span></a></td>${ap?`<td class="hm">${ap[t]||''}</td>`:''}<td>${E(m.rec)}</td><td class="bpw">${sg(m.P)}</td><td class="hm bxx">${sg(m.off)}</td><td class="hm bxx">${sg(m.def)}</td><td class="hm bxx">${sg(m.sos)}</td><td class="hm">${E(m.l10||'')}</td><td class="hm bxx">${E(m.strk||'')}</td><td class="hm">${BFSC.spark(m.hist,m.c)}</td></tr>`}).join('');
 setTimeout(()=>{const i=$('bpq');if(i){i.value=st.pq||'';i.oninput=()=>{st.pq=i.value;clearTimeout(st.pqt);st.pqt=setTimeout(()=>{B.render.power(sport).then(h=>{$('hubbody').innerHTML=h;const j=$('bpq');j.focus();j.setSelectionRange(j.value.length,j.value.length)})},250)}}
  const s=$('bpc');if(s)s.onchange=()=>{st.pconf=s.value;B.refresh()}},0);
 return `${offNote(D,sport)}${head(`BFS ${E(SP[sport].s||SP[sport].n)} Power Rankings <small class="bmut">${E(D.slabel)}</small>`,`Updated ${E(ago(D.at))}`)}
 ${accBox(sport,D)}
 ${SP[sport].coll?`<div class="bfilt"><input id="bpq" class="find" placeholder="Find a team" autocomplete="off"><select id="bpc"><option value="">All conferences</option>${confs.map(c=>`<option ${c===cf?'selected':''}>${E(c)}</option>`).join('')}</select></div>`:''}
 <div class="bxtools"><button class="ghost bxmore" type="button" onclick="const t=this.closest('.bxtools').nextElementSibling.querySelector('table');t.classList.toggle('all');this.textContent=t.classList.contains('all')?'Fewer columns ▴':'More columns: offense, defense, schedule, streak ▾'">More columns: offense, defense, schedule, streak ▾</button><button class="ghost" type="button" onclick="location.hash='vs/${sport}/${E(D.order[0])}/${E(D.order[1])}'">Compare two teams</button><button class="ghost" type="button" data-csv="${E(sport)}-power-rankings">Download this table</button></div>
 <div class="btw"><table class="bxt bpow"><thead><tr><th title="Rank, and the change from a week ago">Rk</th><th>Team</th>${ap?'<th class="hm">AP</th>':''}<th>Record</th><th title="${E(unit(sport))} better than an average team on a neutral field">Power</th><th class="hm bxx" title="Scoring vs average, opponents and home edge removed">Off</th><th class="hm bxx" title="Points allowed vs average (+ is better)">Def</th><th class="hm bxx" title="Average BFS Power of opponents so far">SOS</th><th class="hm">L10</th><th class="hm bxx">Strk</th><th class="hm">Season</th></tr></thead><tbody>${rows}</tbody></table></div>
 <p class="bmut bfoot sm2">Tap a team for its offense, defense, schedule and every game with BFS's pre-game odds.</p>`};

// ---------------------------------------------------------------- Team page
B.showTeam=async(sport,id)=>{
 B.ov('<div class="bload">Loading…</div>','team');const [D,S]=await Promise.all([B.data(sport),B.data('stories')]);const m=D&&D.teams[id];if(!m){B.ov('<div class="panel">Team not found.</div>');return}
 const G=D.games.filter(g=>g[2]===id||g[3]===id).map(g=>{const home=g[2]===id,ms=home?g[4]:g[5],ts=home?g[5]:g[4],p=g[6]==null?null:home?g[6]:1-g[6];return {id:g[0],t:g[1],opp:home?g[3]:g[2],home:home&&!g[8],ms,ts,p,post:g[7]}});
 const N=(D.next||[]).filter(g=>g.h===id||g.a===id);
 const d0=t=>new Date((t-0)*864e5+Date.UTC(2000,0,1)).toLocaleDateString(undefined,{month:'short',day:'numeric'});
 const right=G.filter(g=>g.p!=null&&g.ms!==g.ts&&((g.p>.5)===(g.ms>g.ts))).length,dec=G.filter(g=>g.p!=null&&g.ms!==g.ts).length;
 const chart=BFSC.draw({type:'line',title:`BFS Power through the ${D.slabel} season`,y:`${unit(sport)} vs average`,series:[{name:m.s||m.ab,color:m.c,pts:m.hist}]});
 const sts=(S&&S.stories||[]).filter(s=>s.sport===sport&&(s.team===id||(s.teams||[]).includes(id))).slice(0,4);
 B.ov(`<div class="tmh" style="--tc:${BFSC.vis(m.c,m.c2)}">${B.logo(m.logo,m.ab,'tlb')}<div><h2>${E(m.n)}</h2><div class="bmut">${E(m.conf||SP[sport].n)} · ${E(m.rec)}${m.strk?' · '+E(m.strk):''}</div></div><div class="tmp"><b>${sg(m.P)}</b><small>BFS Power · ${ord(m.rk)}</small></div></div>
 <div class="bstat">${[['Offense',sg(m.off)],['Defense',sg(m.def)],['Schedule faced',sg(m.sos)],['Margin per game',sg(m.mov)],['Expected win %',m.pyth!=null?pc(m.pyth):'–'],['Wins vs expected',m.luck!=null?sg(m.luck):'–']].map(x=>`<div><small>${x[0]}</small><b>${x[1]}</b></div>`).join('')}</div>
 <details class="bexp tmx"><summary>What these numbers mean</summary><p><b>BFS Power</b>: how many ${unit(sport)} better than an average team they are on a neutral field.</p><p><b>Offense and defense</b>: ${unit(sport)} scored and allowed per game compared with an average team, adjusted for opponents and home games. BFS Power also learns from things these two leave out, so they won't add up to it exactly.</p><p><b>Expected win %</b>: what their scoring margin usually produces (the Pythagorean formula, fit on past seasons).</p><p><b>Wins vs expected</b>: positive means more wins than the margin explains, which is often luck in close games.</p></details>
 <div class="tmbtns"><button class="ghost" type="button" onclick="location.hash='vs/${sport}/${E(id)}/${E(D.order.find(t=>t!==id))}'">Compare with another team</button>${(B.ODDS||[]).includes(sport)&&(D.rest||[]).length?`<button class="ghost" type="button" onclick="location.hash='s/${sport}/odds'">Playoff odds</button>`:''}${N.length||(D.rest||[]).length?`<button type="button" class="ghost" data-cal="${E(sport+'|'+id)}">Add games to my calendar</button>`:''}</div>
 ${chart}
 ${N.length?`<h3>Coming up</h3><div class="sglist">${N.map(g=>{const home=g.h===id,o=home?g.a:g.h,p=g.p==null?null:home?g.p:1-g.p;return `<a class="tmrow" href="#g/${sport}/${E(g.id)}"><span class="tmd">${d0(g.t)}</span><span class="btm2">${home?'vs':'at'} ${tLogo(D,o)} ${E(tName(D,o))}</span><b class="tmr">${pc(p)}</b><span class="tmo"><small>BFS win chance${g.line?` · line ${E(g.line)}`:''}${g.tv?` · ${E(g.tv)}`:''}</small></span></a>`}).join('')}</div>`:''}
 <h3>Results <small class="bmut">BFS picked ${right} of ${dec} right · tap a game for its box score</small></h3><div class="sglist">${G.slice().reverse().map(g=>{const r=g.ms>g.ts?'W':g.ms<g.ts?'L':'T';return `<a class="tmrow" href="#g/${sport}/${E(g.id)}"><span class="tmd">${d0(g.t)}</span><span class="btm2">${g.home?'vs':'at'} ${tLogo(D,g.opp)} ${E(tName(D,g.opp))}${g.post===2?' <small class="bmut">doesn\'t count in the standings</small>':g.post?' <small class="bmut">playoffs</small>':''}</span><b class="tmr r${r==='T'?'D':r}">${r} ${g.ms}-${g.ts}</b><span class="tmo"><small>BFS before: ${pc(g.p)} to win${g.p!=null&&g.ms!==g.ts?((g.p>.5)===(g.ms>g.ts)?' ✓':' ✗'):''}</small></span></a>`}).join('')||'<p class="bmut">No games yet this season.</p>'}</div>
 ${sts.length?`<h3>Stories</h3><div class="nlist">${sts.map(s=>BFS.storyRow(s)).join('')}</div>`:''}`,'team')};

// ---------------------------------------------------------------- Game page (ESPN summary, in the browser)
B.showGame=async(sport,id,again)=>{
 if(!again)B.ov('<div class="bload">Loading the box score…</div>','game');
 // a game in progress brings itself up to date every 20 seconds while it is open, without moving what you are reading
 const mineStill=()=>{const o=$('bfsov');return !!o&&!o.hidden&&location.hash===`#g/${sport}/${id}`},later=()=>{clearTimeout(GTIMER);GTIMER=setTimeout(()=>{if(mineStill())document.hidden?later():B.showGame(sport,id,1)},20000)};
 let d;try{const r=await fetch(`https://site.api.espn.com/apis/site/v2/sports/${SP[sport].e}/summary?event=${encodeURIComponent(id)}`);d=await r.json()}catch(e){if(again){later();return}B.ov(`<div class="panel">ESPN's box score did not load. <button class="ghost" onclick="BFS.showGame('${sport}','${E(id)}')">Try again</button></div>`,'game');return}
 const D=sport==='mma'?null:await B.data(sport);const h=d.header||{},c=(h.competitions||[])[0]||{},ty=(c.status||{}).type||{};
 const cs=(c.competitors||[]).slice().sort((x,y)=>x.homeAway==='away'?-1:1);
 const g={id,h:null,a:null,neutral:c.neutralSite,date:c.date};cs.forEach(x=>{const t={id:B.tid(sport,x.team),ab:x.team.abbreviation,n:x.team.displayName,logo:(x.team.logos||[{}])[0].href||x.team.logo,c:x.team.color,c2:x.team.alternateColor,score:x.score,rec:((x.record||[])[0]||{}).summary};g[x.homeAway==='home'?'h':'a']=t});
 const p=B.bfsOdds(sport,g,D);
 const tl=t=>t&&D&&D.teams&&D.teams[t.id]?`#team/${sport}/${E(t.id)}`:'';
 let html=`<div class="gmh">${cs.map(x=>{const t=g[x.homeAway==='home'?'h':'a'],L=tl(t);return `<${L?`a href="${L}"`:'div'} class="gmt">${B.logo(t.logo,t.ab,'tlb')}<b>${E(t.n)}</b><small class="bmut">${E(t.rec||'')}</small><span class="gms">${E(x.score??'')}</span></${L?'a':'div'}>`}).join('<div class="gmv">'+E(ty.shortDetail||'')+'</div>')}</div>`;
 // players in the box score open their BFS player page (fantasy data for the NBA, NHL and MLB; the NFL tools for the NFL)
 let NF=null;if(sport==='nfl'&&typeof PI!=='undefined'){NF={};Object.values(PI).forEach(p=>{if(p&&p.eid)NF[String(p.eid)]=p.id})}
 const plink=id=>id?`#p/${sport}/${E(id)}`:'';   // box scores open the player profile (the fantasy card is one tap from there)
 const top=html;let S='',BX='',PL='',TS='',MU='';
 // the line score: points by period
 const ls=cs.map(x=>(x.linescores||[]).map(l=>l.displayValue??l.value));const np=Math.max(0,...ls.map(a=>a.length));
 if(np){const pn=i=>sport==='nhl'?(i<3?['1st','2nd','3rd'][i]:i===3?'OT':'SO'):sport==='mlb'?String(i+1):['nba','wnba','nfl','ncaaf'].includes(sport)?(i<4?'Q'+(i+1):'OT'+(i>4?i-3:'')):sport==='ncaam'?(i<2?['1st','2nd'][i]:'OT'+(i>2?i-1:'')):String(i+1);
  const extra=sport==='mlb'?['H','E']:[];const ex=(x,k)=>{const s=((x.statistics||[]).find(t=>t.abbreviation===k||t.name===(k==='H'?'hits':'errors'))||{}).displayValue;return s??''};
  S+=`<h3>Line score</h3><div class="btw"><table class="bxt gls"><thead><tr><th></th>${Array.from({length:np},(_,i)=>`<th>${pn(i)}</th>`).join('')}<th>${sport==='mlb'?'R':'T'}</th>${extra.map(k=>`<th>${k}</th>`).join('')}</tr></thead><tbody>${cs.map((x,j)=>`<tr><td><b>${E(x.team.abbreviation)}</b></td>${Array.from({length:np},(_,i)=>`<td>${E(ls[j][i]??'')}</td>`).join('')}<td><b>${E(x.score??'')}</b></td>${extra.map(k=>`<td>${E(ex(x,k))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}
 // MLB: who is pitching
 const prob=cs.map(x=>((x.probables||[])[0]||{}).athlete).filter(Boolean);if(prob.length&&ty.state==='pre')S+=`<h3>Probable pitchers</h3><div class="glead">${cs.map(x=>{const a=((x.probables||[])[0]||{}).athlete;return a?`<a href="${plink(a.id)}">${face((a.headshot&&a.headshot.href)||hs(sport,a.id),a.displayName)}<span><b>${E(a.displayName)}</b><small class="bmut">${E(x.team.abbreviation)}${(x.probables[0].statistics||[]).length?' · '+E(x.probables[0].statistics.map(s=>s.displayValue+' '+(s.abbreviation||'')).join(', ')):''}</small></span></a>`:''}).join('')}</div>`;
 // the win-probability chart (ESPN's play-by-play model), when ESPN has one
 const wp=(d.winprobability||[]).filter(x=>x.homeWinPercentage!=null);
 if(wp.length>5){const n=wp.length,W=640,H=190,X=i=>8+(W-16)*i/(n-1),Y=v=>10+(H-20)*(1-v);const pts=wp.map((x,i)=>`${X(i).toFixed(1)},${Y(x.homeWinPercentage).toFixed(1)}`).join(' ');
  const hc='#'+(g.h.c||'3ddc97'),ac='#'+(g.a.c||'ff6b6b'),last=wp[n-1].homeWinPercentage,cid='wpc'+Math.random().toString(36).slice(2,7);
  S+=`<div class="panel gwinp"><h3>Win probability <small class="bmut">ESPN's in-game model</small></h3><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${E(g.h.ab)} win probability over the game, now ${Math.round(100*last)}%"><defs><clipPath id="${cid}a"><rect x="0" y="0" width="${W}" height="${Y(.5)}"/></clipPath><clipPath id="${cid}b"><rect x="0" y="${Y(.5)}" width="${W}" height="${H}"/></clipPath></defs>
   <polygon points="${X(0)},${Y(.5)} ${pts} ${X(n-1)},${Y(.5)}" fill="${E(hc)}" opacity=".55" clip-path="url(#${cid}a)"/><polygon points="${X(0)},${Y(.5)} ${pts} ${X(n-1)},${Y(.5)}" fill="${E(ac)}" opacity=".55" clip-path="url(#${cid}b)"/>
   <line x1="0" x2="${W}" y1="${Y(.5)}" y2="${Y(.5)}" class="bz" stroke-dasharray="4 4"/><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.6"/>
   <text x="12" y="24" class="bv">${E(g.h.ab)} 100%</text><text x="12" y="${H-14}" class="bv">${E(g.a.ab)} 100%</text><text x="${W-12}" y="${Math.min(H-14,Math.max(24,Y(last)-8))}" text-anchor="end" class="bv"><tspan font-weight="800">${E(last>=.5?g.h.ab:g.a.ab)} ${Math.round(100*Math.max(last,1-last))}%</tspan></text></svg>
   <p class="bmut">Left to right is the game. Above the dashed middle line the ${E(g.h.n)} were favored, below it the ${E(g.a.n)}; the farther from the line, the surer it looked. Big jumps are the swing plays.</p></div>`}
 if(p!=null&&B.strongPick(sport,g,D))S+=`<p class="gstrong">${B.STRONG} BFS likes the ${E(p>=.5?g.h.n:g.a.n)} at ${pc(Math.max(p,1-p))}. On past seasons, picks this sure were right at least 75% of the time.</p>`;
 if(p!=null)S+=BFSC.draw({type:'odds',title:ty.state==='pre'?'BFS win chances':'BFS win chances before the game',rows:[{k:g.a.ab,v:1-p,c:g.a.c},{k:g.h.ab,v:p,c:g.h.c}]});
 const nx=D&&(D.next||[]).find(x=>String(x.id)===String(id)),LW=D&&D.model&&D.model.lines&&D.model.lines.w||{};if(p!=null&&nx&&nx.out&&((nx.out.h||[]).length||(nx.out.a||[]).length))S+=`<p class="bmut gout">${nx.ln&&!(LW.a||LW.d)?'Out for this game':"BFS's chance counts who is out"} (${sport==='nfl'?"the league's injury report and injured reserve":"ESPN's injury report"}): ${[[g.a,nx.out.a],[g.h,nx.out.h]].filter(x=>(x[1]||[]).length).map(([t,L])=>`${E(t.ab)} without ${E(L.join(', '))}`).join('; ')}. ${nx.ln&&!(LW.a||LW.d)?'The betting line already counts them, so BFS doesn\'t count them twice.':'Tested on past seasons, counting them made the picks better.'}</p>`;
 if(p!=null&&nx&&nx.sp)S+=`<p class="bmut gout">BFS's chance counts tonight's starters: ${E(nx.sp.a)} for ${E(g.a.ab)}, ${E(nx.sp.h)} for ${E(g.h.ab)}.</p>`; const pc0=(d.pickcenter||[])[0];if(pc0&&(pc0.details||pc0.overUnder!=null))S+=`<p class="bmut">Betting line: ${E(pc0.details||'')}${pc0.overUnder!=null?` · total ${E(pc0.overUnder)}`:''}${pc0.provider&&pc0.provider.name?` (${E(pc0.provider.name)})`:''}</p>`;
 // game leaders
 const LD=(d.leaders||[]).filter(t=>(t.leaders||[]).some(c=>(c.leaders||[]).length));
 if(LD.length)S+=`<h3>Game leaders</h3><div class="gleads">${LD.map(t=>`<div class="panel"><h4>${B.logo((t.team&&(t.team.logo||((t.team.logos||[{}])[0]||{}).href))||'',t.team&&t.team.abbreviation)} ${E(t.team&&(t.team.displayName||t.team.abbreviation)||'')}</h4>${(t.leaders||[]).filter(c=>(c.leaders||[]).length).slice(0,4).map(c=>{const l=c.leaders[0],a=l.athlete||{};return `<a class="glrow" href="${plink(a.id)}">${face((a.headshot&&a.headshot.href)||hs(sport,a.id),a.displayName)}<span><small class="bmut">${E(c.displayName||c.name)}</small><b>${E(a.shortName||a.displayName||'')}</b><small>${E(l.displayValue||'')}</small></span></a>`}).join('')}</div>`).join('')}</div>`;
 const art=d.article||(d.news&&(d.news.articles||[])[0]);if(art&&art.headline)S+=`<div class="panel grecap"><small class="bmut">${ty.state==='post'?'Recap':'Preview'} · ESPN</small><b>${E(art.headline)}</b>${art.description?`<p>${E(art.description)}</p>`:''}${art.links&&art.links.web&&art.links.web.href?`<a href="${E(art.links.web.href)}" target="_blank" rel="noopener">Read on ESPN →</a>`:''}</div>`;
 const bx=d.boxscore||{};
 if((bx.teams||[]).length===2){const T=bx.teams,labels=(T[0].statistics||[]).map(s=>s.label||s.name);
  const num=v=>{const m=String(v??'').match(/^-?[\d.]+/);return m?parseFloat(m[0]):null};
  TS+=`<div class="btw"><table class="bxt bts"><thead><tr><th>${E(T[0].team.abbreviation)}</th><th></th><th>${E(T[1].team.abbreviation)}</th></tr></thead><tbody>${labels.map((l,i)=>{const a=((T[0].statistics||[])[i]||{}).displayValue,b=((T[1].statistics||[])[i]||{}).displayValue,x=num(a),y=num(b),w=x!=null&&y!=null&&x+y>0&&!/%|-/.test(String(a))?x/(x+y):null;
   return `<tr><td>${E(a)}</td><td class="bmut">${E(l)}${w!=null?`<div class="tsb"><i style="width:${(100*w).toFixed(1)}%"></i></div>`:''}</td><td>${E(b)}</td></tr>`}).join('')}</tbody></table></div><p class="bmut">The bar under each count splits the two teams' totals (left team on the left).</p>`}
 // the box score, one team at a time: starters first where the sport has them, the team's totals, and who did not play
 const bxT=(bx.players||[]).map(tp=>({id:B.tid(sport,tp.team),ab:tp.team.abbreviation,n:tp.team.displayName,s:tp.team.shortDisplayName,logo:(tp.team.logos||[{}])[0].href||tp.team.logo,html:(tp.statistics||[]).map(sx=>{
  const all=sx.athletes||[],ath=all.filter(a=>a.stats&&a.stats.length&&!a.didNotPlay),dnp=all.filter(a=>a.didNotPlay||!(a.stats||[]).length);if(!ath.length)return '';
  const nc=(sx.labels||[]).length+1,two=ath.some(a=>a.starter)&&ath.some(a=>!a.starter)&&['nba','wnba','ncaam'].includes(sport),nm=sx.text||sx.name||sx.type||'';
  const row=a=>{const at=a.athlete||{},L=plink(at.id);return `<tr><td class="bpl">${face((at.headshot&&at.headshot.href)||hs(sport,at.id),at.displayName)}<span>${L?`<a href="${L}">${E(at.shortName||at.displayName)}</a>`:E(at.shortName||at.displayName)}<small class="bmut">${E((at.position||a.position||{}).abbreviation||'')}</small></span></td>${a.stats.map(v=>`<td>${E(v)}</td>`).join('')}</tr>`},sep=t=>`<tr class="bxsep"><th colspan="${nc}">${t}</th></tr>`;
  return `${nm?`<h4 class="bxh4">${E(nm)}</h4>`:''}<div class="btw bstick"><table class="bxt bbox" data-nosort><thead><tr><th>Player</th>${(sx.labels||[]).map((l,i)=>`<th title="${E((sx.descriptions||[])[i]||'')}">${E(l)}</th>`).join('')}</tr></thead><tbody>${two?sep('Starters')+ath.filter(a=>a.starter).map(row).join('')+sep('Bench')+ath.filter(a=>!a.starter).map(row).join(''):ath.map(row).join('')}${(sx.totals||[]).some(x=>x!=='')?`<tr class="bxtot"><td><b>Team</b></td>${sx.totals.map(v=>`<td><b>${E(v)}</b></td>`).join('')}</tr>`:''}</tbody></table></div>${two&&dnp.length?`<p class="bmut">Did not play: ${dnp.map(a=>E((a.athlete||{}).displayName||'')+(a.reason?` (${E(String(a.reason).toLowerCase())})`:'')).join(', ')}.</p>`:''}`}).join('')})).filter(t=>t.html);
 if(bxT.length)BX=bxT.length>1?B.sides('box'+id,sport,bxT):`<h3>${E(bxT[0].n)}</h3>${bxT[0].html}`;
 if(!BX&&ty.state==='pre')BX='<p class="bmut">The box score appears once the game starts.</p>';
 // plays: scoring plays (football, hockey, baseball), and the latest plays while a game is on
 const tab_=id=>{const t=cs.find(x=>String(x.team.id)===String(id));return t?t.team.abbreviation:''};
 const SP_=(d.scoringPlays||[]).length?d.scoringPlays:(d.plays||[]).filter(x=>x.scoringPlay&&sport!=='nba'&&sport!=='wnba'&&sport!=='ncaam');
 if(SP_.length)PL+=`<h3>Scoring plays</h3><div class="gplays">${SP_.map(x=>`<div class="gplay"><span class="gpt">${E((x.period&&(x.period.displayValue||x.period.number))||'')} ${E((x.clock&&x.clock.displayValue)||'')}</span><b>${E(tab_(x.team&&x.team.id)||'')}</b><span>${E(x.text||(x.type&&x.type.text)||'')}</span><span class="gsc">${E(x.awayScore??'')}-${E(x.homeScore??'')}</span></div>`).join('')}</div>`;
 const LP=(d.plays||[]).slice(-15).reverse();if(LP.length)PL+=`<h3>${ty.state==='in'?'Latest plays':'Last plays'}</h3><div class="gplays">${LP.map(x=>`<div class="gplay${x.scoringPlay?' sc':''}"><span class="gpt">${E((x.period&&(x.period.displayValue||x.period.number))||'')} ${E((x.clock&&x.clock.displayValue)||'')}</span><b>${E(tab_(x.team&&x.team.id)||'')}</b><span>${E(x.text||'')}</span><span class="gsc">${E(x.awayScore??'')}-${E(x.homeScore??'')}</span></div>`).join('')}</div>`;
 // matchup: injuries, form, season series, the venue
 const IJ=(d.injuries||[]).filter(t=>(t.injuries||[]).length);
 if(IJ.length)MU+=`<h3>Injuries</h3><div class="gleads">${IJ.map(t=>`<div class="panel"><h4>${E((t.team&&(t.team.displayName||t.team.abbreviation))||'')}</h4><ul class="ginj">${t.injuries.slice(0,10).map(i=>`<li><a href="${plink(i.athlete&&i.athlete.id)}">${E((i.athlete&&i.athlete.displayName)||'')}</a> <b class="bxl">${E(i.status||(i.type&&i.type.description)||'')}</b>${i.details&&i.details.type?` <small class="bmut">${E(i.details.type)}</small>`:''}</li>`).join('')}</ul></div>`).join('')}</div>`;
 const L5=(d.lastFiveGames||[]).filter(t=>(t.events||[]).length);
 if(L5.length)MU+=`<h3>Last five games</h3><div class="gleads">${L5.map(t=>`<div class="panel"><h4>${E((t.team&&(t.team.displayName||t.team.abbreviation))||'')}</h4><div class="gl5">${t.events.map(e=>`<span class="r${e.gameResult==='W'?'W':e.gameResult==='L'?'L':'D'}" title="${E((e.atVs||'')+' '+((e.opponent||{}).abbreviation||'')+' '+(e.score||''))}"><b>${E(e.gameResult||'')}</b><small>${E((e.atVs||'')+' '+((e.opponent||{}).abbreviation||''))}</small><small>${E(e.score||'')}</small></span>`).join('')}</div></div>`).join('')}</div>`;
 const SS=(d.seasonseries||[])[0];if(SS&&SS.summary)MU+=`<h3>Season series</h3><p>${E(SS.summary)}${SS.description?` <small class="bmut">${E(SS.description)}</small>`:''}</p>`;
 const GI=d.gameInfo||{},vn=GI.venue||{};
 const info=[vn.fullName?`${vn.fullName}${vn.address&&vn.address.city?`, ${vn.address.city}${vn.address.state?', '+vn.address.state:''}`:''}`:'',GI.attendance?`Attendance ${Number(GI.attendance).toLocaleString()}`:'',g.date?new Date(g.date).toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'',(c.broadcasts||[]).map(b=>(b.names||[]).join('/')).filter(Boolean).join(', '),GI.weather&&GI.weather.temperature?`${GI.weather.temperature}°F${GI.weather.displayValue?' '+GI.weather.displayValue:''}`:''].filter(Boolean);
 const off=(GI.officials||[]).map(o=>o.displayName||o.fullName).filter(Boolean);
 if(info.length||off.length)MU+=`<h3>Game info</h3><ul class="ginfo">${info.map(x=>`<li>${E(x)}</li>`).join('')}${off.length?`<li>Officials: ${E(off.join(', '))}</li>`:''}</ul>`;
 (again?B.ovAgain:B.ov)(top+gameTabs([['sum','Summary',S],['box','Box score',BX],['plays','Plays',PL],['team','Team stats',TS],['match','Matchup',MU]])+'<p class="bmut bfoot">Live data: ESPN. Photos: ESPN.</p>','game');
 clearTimeout(GTIMER);if(ty.state==='in')later()};
// the tabs of a game page: Summary first before and during a game, whatever you picked last while you go from game to game
function gameTabs(L){const tabs=L.filter(t=>t[2]),cur=tabs.some(t=>t[0]===GTAB)?GTAB:(tabs[0]||[])[0];
 return (tabs.length>1?`<div class="gtabs" role="tablist">${tabs.map(t=>`<button type="button" role="tab" data-gtab="${t[0]}" aria-selected="${t[0]===cur}" class="${t[0]===cur?'on':''}">${t[1]}</button>`).join('')}</div>`:'')+tabs.map(t=>`<div class="gpane" data-gp="${t[0]}"${t[0]===cur||tabs.length===1?'':' hidden'}>${t[2]}</div>`).join('')}
B.gameTabs=gameTabs;
let GTAB='sum',GTIMER=0;
document.addEventListener('click',e=>{const b=e.target.closest('[data-gtab]');if(!b)return;GTAB=b.dataset.gtab;const box=b.closest('#bfsovc')||document;box.querySelectorAll('[data-gtab]').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-selected',String(x===b))});box.querySelectorAll('[data-gp]').forEach(x=>x.hidden=x.dataset.gp!==GTAB)});

// ---------------------------------------------------------------- Standings (ESPN, in the browser)
B.render.standings=async sport=>{
 const q=['nhl','nba','nfl','mlb'].includes(sport)?'?level=3':'';
 const [r,D]=await Promise.all([fetch(`https://site.api.espn.com/apis/v2/sports/${SP[sport].e}/standings${q}`).then(x=>x.json()).catch(()=>null),B.data(sport)]);
 if(!r)return `<div class="panel">ESPN's standings did not load. <button class="ghost" onclick="BFS.refresh()">Try again</button></div>`;
 const groups=[];(function walk(n,par){if(n.standings&&n.standings.entries&&n.standings.entries.length)groups.push({n:n.name,par,e:n.standings.entries});(n.children||[]).forEach(c=>walk(c,n.name))})(r,null);
 const val=(en,k)=>{const s=(en.stats||[]).find(x=>x.name===k||x.type===k);return s?s.displayValue:''};
 const hasOT=sport==='nhl',isCol=SP[sport].coll;
 return `${head(`${E(SP[sport].n)} standings`,'From ESPN · BFS Power rank for comparison')}<div class="bgrid2">${groups.map(gp=>`<div class="panel bstd"><h3>${E(gp.n)}${gp.par&&gp.par!==r.name?` <small class="bmut">${E(gp.par)}</small>`:''}</h3><div class="btw"><table class="bxt"><thead><tr><th>Team</th><th>${isCol?'Conf':'W'}</th><th>${isCol?'Overall':'L'}</th>${hasOT?'<th>OTL</th><th>PTS</th>':isCol?'':'<th>PCT</th><th class="hm">GB</th>'}<th class="hm">Strk</th><th title="BFS Power rank">BFS</th></tr></thead><tbody>${gp.e.slice().sort((a,b)=>(+val(a,'playoffSeed')||99)-(+val(b,'playoffSeed')||99)).map(en=>{const t=en.team,id=B.tid(sport,t),m=D&&D.teams[id];
  return `<tr><td class="btm"><a href="#team/${sport}/${E(id)}">${B.logo((t.logos||[{}])[0].href,t.abbreviation)}<span>${E(t.shortDisplayName||t.displayName)}</span></a></td>${isCol?`<td>${E(val(en,'vsconf')||((en.stats||[]).find(x=>/conf/i.test(x.name||x.type||''))||{}).displayValue||'')}</td><td>${E(val(en,'overall')||val(en,'total'))}</td>`:`<td>${E(val(en,'wins'))}</td><td>${E(val(en,'losses'))}</td>`}${hasOT?`<td>${E(val(en,'otLosses'))}</td><td>${E(val(en,'points'))}</td>`:isCol?'':`<td>${E(val(en,'winPercent'))}</td><td class="hm">${E(val(en,'gamesBehind'))}</td>`}<td class="hm">${E(val(en,'streak'))}</td><td>${m?m.rk:''}</td></tr>`}).join('')}</tbody></table></div></div>`).join('')}</div>`};

// ---------------------------------------------------------------- Fantasy
const CATS={nba:['PTS','REB','AST','STL','BLK','3PM','FG%','FT%','TO'],nhl_sk:['G','A','+/-','PIM','PPP','SOG','ATOI'],nhl_g:['W','GAA','SV%'],mlb_bat:['R','HR','RBI','SB','AVG'],mlb_pit:['W','SV','K','ERA','WHIP']};
// ---------------------------------------------------------------- Fantasy tools beyond the rankings (NBA, NHL, MLB): the same sections the NFL has
const FVIEWS={in:[['rank','Rankings'],['week','This week'],['wire','Waivers'],['hot','Hot & cold'],['trade','Trade values']],pre:[['rank','Rankings'],['draft','Draft board'],['tiers','Tiers']]};
const T0D=Date.UTC(2000,0,1)/864e5;
function weekSlate(D){const t0=Date.now()/864e5-T0D,R=((D&&D.rest)||[]).filter(r=>!r[3]&&r[0]>=t0-.2&&r[0]<=t0+7),n={};R.forEach(([,h,a])=>{n[h]=(n[h]||0)+1;n[a]=(n[a]||0)+1});return n}
function fRow(sport,p,i,right,sub){return `<a class="frow" href="#pl/${sport}/${E(p.id)}"><span class="frk">${i+1}</span>${face(hs(sport,p.id),p.n)}<span class="fn"><b>${E(p.n)}</b><small class="bmut">${E(p.tm||'')} · ${E((p.el&&p.el.length?p.el:[p.pos]).join('/'))}${p.inj?` · <b class="bxl">${E(String(p.inj).replace(/_/g,' ').toLowerCase())}</b>`:''}${sub?' · '+sub:''}</small></span><span class="fv">${right}</span></a>`}
async function fantasyView(sport,F,v){const D=await B.data(sport),P=F.players.filter(p=>p.fp!=null);let html='';
 const fpl=sport==='nba'?'fantasy points a game':'fantasy points a game';
 if(v==='week'){const n=weekSlate(D),L=P.filter(p=>!/OUT|INJURY_RESERVE/.test(p.inj||'')).map(p=>({p,g:n[String(p.tid)]||0,w:(n[String(p.tid)]||0)*p.fp})).filter(x=>x.g).sort((a,b)=>b.w-a.w).slice(0,100);
  const cnt=Object.values(n);const mx=Math.max(0,...cnt),mn=cnt.length?Math.min(...cnt):0;
  html=`<p class="bmut">Games in the next 7 days × BFS projection. In weekly leagues, volume wins: a player with ${mx} games${mn<mx?` beats an equal one with ${mn}`:''}. Players listed as out are left off.</p><div class="flist">${L.map((x,i)=>fRow(sport,x.p,i,`<b>${f1(x.w,0)}</b><small>${x.g} game${x.g>1?'s':''} × ${f1(x.p.fp)}</small>`,x.g>=4?'<b class="bxw">volume week</b>':x.g<=2?'light week':'')).join('')}</div>`}
 else if(v==='wire'){const n=weekSlate(D),L=P.filter(p=>(p.own??100)<50&&!/OUT|INJURY_RESERVE/.test(p.inj||'')).sort((a,b)=>b.fp-a.fp).slice(0,60);
  html=`<p class="bmut">Rostered in fewer than half of ESPN leagues, best BFS projection first. The reason to add each one is listed under his name.</p><div class="flist">${L.map((p,i)=>{const why=[];if(p.fp_l15!=null&&p.fp_s!=null&&p.fp_l15-p.fp_s>=(sport==='nba'?3:.5))why.push(`hot: ${f1(p.fp_l15)} over 15 days`);if((n[String(p.tid)]||0)>=4)why.push(`${n[String(p.tid)]} games this week`);if(p.rk_p&&p.rk_p<=150)why.push(`No. ${p.rk_p} in BFS value`);if(p.fp_e!=null&&p.fp_e>p.fp+1)why.push(`ESPN projects ${f1(p.fp_e)}`);
   return fRow(sport,p,i,`<b>${f1(p.fp)}</b><small>${Math.round(p.own||0)}% rostered</small>`,why.join(' · '))}).join('')}</div>`}
 else if(v==='hot'){const big=sport==='nba'?3:.5,ok=P.filter(p=>p.fp_l15!=null&&p.fp_s!=null&&(p.gp||0)>=8&&(p.own??0)>=5),d=p=>p.fp_l15-p.fp_s;
  const up=ok.filter(p=>d(p)>=big).sort((a,b)=>d(b)-d(a)).slice(0,20),dn=ok.filter(p=>d(p)<=-big).sort((a,b)=>d(a)-d(b)).slice(0,20);
  const col=(t,L,cls)=>`<div class="panel"><h3>${t}</h3><div class="flist">${L.map((p,i)=>fRow(sport,p,i,`<b class="${cls}">${sg(d(p),1)}</b><small>${f1(p.fp_l15)} vs ${f1(p.fp_s)}</small>`,'')).join('')||'<p class="bmut">Nobody right now.</p>'}</div></div>`;
  html=`<p class="bmut">The last 15 days against the whole season, ${fpl}. In BFS's tests most streaks faded, so the projection gives the last 15 days only ${Math.round(100*((F.model||{}).r||0))}% of the say: treat a hot streak as a reason to look, not to pay full price.</p><div class="bgrid2">${col('Heating up',up,'bxw')}${col('Cooling off',dn,'bxl')}</div>`}
 else if(v==='trade'){const L=P.filter(p=>p.ros!=null).sort((a,b)=>b.ros-a.ros).slice(0,150);const tiers=[[12,'Tier 1 · franchise'],[30,'Tier 2 · stars'],[60,'Tier 3 · strong starters'],[100,'Tier 4 · starters'],[150,'Tier 5 · depth']];let i0=0;
  html=`<p class="bmut">Rest-of-season value: BFS projection × games left, in ESPN's default points. Trade within a tier and you swap like for like; moving up a tier usually costs two players from the tier below.</p>${tiers.map(([n,t])=>{const S=L.slice(i0,n),st0=i0;i0=n;return S.length?`<h3>${t}</h3><div class="flist">${S.map((p,i)=>fRow(sport,p,st0+i,`<b>${f1(p.ros,0)}</b><small>${p.left??'–'} games left × ${f1(p.fp)}</small>`,'')).join('')}</div>`:''}).join('')}`}
 else if(v==='draft'){const L=P.filter(p=>p.adp!=null&&p.rk_p).map(p=>({p,d:p.adp-p.rk_p}));const val=L.filter(x=>x.d>=15&&x.p.rk_p<=200).sort((a,b)=>b.d-a.d).slice(0,25),over=L.filter(x=>x.d<=-15&&x.p.adp<=200).sort((a,b)=>a.d-b.d).slice(0,25);
  const col=(t,S,cls,note)=>`<div class="panel"><h3>${t}</h3><p class="bmut">${note}</p><div class="flist">${S.map((x,i)=>fRow(sport,x.p,i,`<b class="${cls}">${x.d>0?'+':''}${Math.round(x.d)}</b><small>BFS No. ${x.p.rk_p} · ADP ${f1(x.p.adp,1)}</small>`,'')).join('')||'<p class="bmut">None.</p>'}</div></div>`;
  html=`<p class="bmut">ADP is where a player goes on average in ESPN drafts. The difference from BFS's rank tells you who to wait on and who to grab early.</p><div class="bgrid2">${col('Values: BFS likes more than drafters',val,'bxw','Drafted later than BFS ranks them: let them come to you, then pounce.')}${col('Overdrafted: BFS likes less',over,'bxl','Drafted earlier than BFS ranks them: let someone else pay that price.')}</div>`}
 else if(v==='tiers'){const L=P.filter(p=>p.rk_p).sort((a,b)=>a.rk_p-b.rk_p).slice(0,200);const cuts=[[12,'Round 1'],[24,'Round 2'],[48,'Rounds 3-4'],[96,'Rounds 5-8'],[200,'Rounds 9 and later']];let i0=0;
  html=`<p class="bmut">BFS's board in 12-team-league rounds, by projected season points.</p>${cuts.map(([n,t])=>{const S=L.slice(i0,n),s0=i0;i0=n;return S.length?`<h3>${t}</h3><div class="flist">${S.map((p,i)=>fRow(sport,p,s0+i,`<b>${f1(p.fp)}</b><small>${p.adp!=null?'ADP '+f1(p.adp,1):''}</small>`,'')).join('')}</div>`:''}).join('')}`}
 return html}
const fantasyRank=async sport=>{

 const F=await B.data(sport+'_fantasy');if(!F)return '<div class="panel">Fantasy rankings are not available right now.</div>';
 const grps=[...new Set(F.players.map(p=>p.grp))],grp=grps.includes(st.fgrp)?st.fgrp:grps[0];const mode=st.fmode||'pts',q=(st.fq||'').toLowerCase(),pos=st.fpos||'';
 const GN={all:'All players',sk:'Skaters',g:'Goalies',bat:'Hitters',pit:'Pitchers'};
 const cats=CATS[sport==='nba'?'nba':sport+'_'+grp]||[];const nine=sport==='nba'&&st.f8===true?cats.filter(c=>c!=='TO'):cats;
 let P=F.players.filter(p=>p.grp===grp&&(!q||p.n.toLowerCase().includes(q))&&(!pos||(p.el||[]).includes(pos)||p.pos===pos));
 const cv=p=>nine.reduce((s,c)=>s+((p.z||{})[c]||0),0);
 P.sort(mode==='pts'?(a,b)=>b.fp-a.fp:(a,b)=>cv(b)-cv(a));P=P.slice(0,300);
 const posl=[...new Set(F.players.filter(p=>p.grp===grp).flatMap(p=>p.el&&p.el.length?p.el:[p.pos]))];
 setTimeout(()=>{const i=$('bfq');if(i){i.value=st.fq||'';i.oninput=()=>{st.fq=i.value;clearTimeout(st.fqt);st.fqt=setTimeout(()=>B.render.fantasy(sport).then(h=>{$('hubbody').innerHTML=h;const j=$('bfq');j.focus();j.setSelectionRange(j.value.length,j.value.length)}),250)}}
  document.querySelectorAll('#hubbody [data-fm]').forEach(b=>b.onclick=()=>{const[k,v]=b.dataset.fm.split(':');st[k]=v==='true'?true:v==='false'?false:v;B.refresh()});const s=$('bfp');if(s)s.onchange=()=>{st.fpos=s.value;B.refresh()}},0);
 const pts=(F.scoring&&F.scoring.points&&F.scoring.points.items)||[];
 const T=F.model||{},rm=T.rmse_test;
 const hd=`${head(`BFS ${E(SP[sport].n)} fantasy rankings <small class="bmut">${E(F.label)}</small>`,`Updated ${E(ago(F.at))}`)}
 <details class="panel bexp"><summary><b>How these rankings work</b></summary>${F.mode==='in'?`<p>Each player's projection, per game and for every stat, uses this season so far, the last 15 days and ESPN's projection.${T.k1?` It splits each stat in two. <b>What he does per minute</b> changes slowly, so ESPN's projection counts as much as ${T.k1} games of this season. <b>How many minutes he plays</b> changes fast, so there it counts as ${T.k2} games, and the last 15 days get ${Math.round(100*T.rm)}% of the weight. The projection is the two multiplied, with ${Math.round(100*T.r1)}% from the last 15 days as they were.${F.sport==='nhl'?' Goalies use one blend without the split.':''} The weights were fit on the 2024 and 2025 seasons.`:` <i>(1 − r) × (n·season + k·ESPN) / (n + k) + r × last 15 days</i>, where n is games played, k = ${T.k} and r = ${T.r}, fit on the 2024 and 2025 seasons.`}</p>${rm?`<p>Tested on 2026 (not used to fit): BFS missed each player's rest-of-season fantasy points per game by ${rm.BFS} on average (root-mean-square), against ${rm['the old blend']?`${rm['the old blend']} for BFS's earlier formula, `:''}${rm['season so far']} for using the season so far, ${rm['last 15 days']} for the last 15 days and ${rm['last season']} for last season's average.</p>`:''}`:`<p>Before the season: the last three seasons weighted 5-4-3 and pulled toward the league average (the Marcel method), playing time from the last two seasons; when ESPN publishes its ${E(F.season+1)} projections they are blended in 50/50.</p>`}
 <p><b>Points</b> use ESPN's default ${E(SP[sport].n)} points scoring (${pts.length} scoring rules, read from ESPN every update). <b>Categories</b> use the standard z-score method: for each category, how far a player is above the average rostered player (10-team leagues), in standard deviations; percentages are weighted by attempts.</p></details>`;
 const ctl=`<div class="bfilt">${grps.length>1?`<div class="pills">${grps.map(x=>`<button data-fm="fgrp:${x}" class="${x===grp?'on':''}">${GN[x]||x}</button>`).join('')}</div>`:''}<div class="pills"><button data-fm="fmode:pts" class="${mode==='pts'?'on':''}">Points</button><button data-fm="fmode:cat" class="${mode==='cat'?'on':''}">Categories</button></div>${sport==='nba'&&mode==='cat'?`<div class="pills"><button data-fm="f8:false" class="${st.f8!==true?'on':''}">9-cat</button><button data-fm="f8:true" class="${st.f8===true?'on':''}">8-cat</button></div>`:''}<select id="bfp"><option value="">All positions</option>${posl.map(x=>`<option ${x===pos?'selected':''}>${E(x)}</option>`).join('')}</select><input id="bfq" class="find" placeholder="Find a player" autocomplete="off"></div>`;
 const inj=p=>p.inj?`<i class="binj" title="${E(p.inj.replace(/_/g,' ').toLowerCase())}">${E(p.inj==='DAY_TO_DAY'?'DTD':p.inj==='INJURY_RESERVE'?'IR':p.inj==='OUT'?'O':p.inj.slice(0,3))}</i>`:'';
 const zchips=p=>`<span class="zch sm2">${nine.map(c=>{const z=(p.z||{})[c];return `<i style="--z:${Math.max(-2.5,Math.min(2.5,z||0))}">${E(c)} ${z==null?'–':sg(z)}</i>`}).join('')}</span>`;
 const who=(p,i,cat)=>`<td class="bxr">${i+1}</td><td class="bpl">${face(hs(sport,p.id),p.n)}<span><a href="#pl/${sport}/${E(p.id)}">${E(p.n)}</a> ${inj(p)}<small class="bmut">${E(p.tm||'')} ${E((p.el&&p.el.length?p.el:[p.pos]).join(', '))}${p.own!=null?`<span class="sm2">${Math.round(p.own)}% owned</span>`:''}</small>${cat?zchips(p):''}</span></td><td class="hm">${p.own!=null?Math.round(p.own)+'%':''}</td>`;
 let table;
 if(mode==='pts'){const inS=F.mode==='in';
  table=`<table class="bxt bfan"><thead><tr><th>#</th><th>Player</th><th class="hm" title="Rostered in ESPN leagues">Own</th>${inS?'<th title="BFS projected fantasy points per game, rest of season">BFS FP/G</th><th class="hm">Season</th><th class="hm">Last 15 d</th><th class="hm">ESPN proj</th><th class="hm" title="Projected points over the team\'s remaining games">ROS pts</th>':'<th title="BFS projected season total">BFS proj</th><th class="hm">Last season</th>'}</tr></thead><tbody>${P.map((p,i)=>`<tr>${who(p,i)}${inS?`<td class="bpw">${f1(p.fp)}</td><td class="hm">${f1(p.fp_s)}</td><td class="hm">${f1(p.fp_l15)}</td><td class="hm">${f1(p.fp_e)}</td><td class="hm">${p.ros!=null?Math.round(p.ros):'–'}</td>`:`<td class="bpw">${Math.round(p.fp)}</td><td class="bmut hm">${Object.entries(p.season||{}).filter(x=>x[1]!=null).map(([k,v])=>`${k} ${v}`).join(' · ')}</td>`}</tr>`).join('')}</tbody></table>`}
 else table=`<table class="bxt bfan"><thead><tr><th>#</th><th>Player</th><th class="hm">Own</th><th title="Total z-score">Value</th>${nine.map(c=>`<th class="hm">${E(c)}</th>`).join('')}</tr></thead><tbody>${P.map((p,i)=>`<tr>${who(p,i,1)}<td class="bpw">${sg(cv(p))}</td>${nine.map(c=>{const z=(p.z||{})[c];return `<td class="z hm" style="--z:${Math.max(-2.5,Math.min(2.5,z||0))}">${z==null?'–':sg(z)}</td>`}).join('')}</tr>`).join('')}</tbody></table>`;
 return hd+ctl+`<div class="btw">${table}</div><p class="bmut bfoot">Stats, projections, ownership and injury status: ESPN's public fantasy data. Photos: ESPN.</p>`};
B.render.fantasy=async sport=>{const F=await B.data(sport+'_fantasy');if(!F)return '<div class="panel">Fantasy rankings are not available right now.</div>';
 const VS=FVIEWS[F.mode==='in'?'in':'pre'],v=VS.some(x=>x[0]===st.fview)?st.fview:'rank';
 const bar=`<nav class="pills fvbar" aria-label="Fantasy tools">${VS.map(([k,n])=>`<button type="button" data-fv="${k}" class="${k===v?'on':''}">${E(n)}</button>`).join('')}</nav>`;
 if(v==='rank'){const h=await fantasyRank(sport);const i=h.indexOf('</div>');return i>=0?h.slice(0,i+6)+bar+h.slice(i+6):bar+h}
 return `${head(`BFS ${E(SP[sport].n)} fantasy · ${E(VS.find(x=>x[0]===v)[1])} <small class="bmut">${E(F.label)}</small>`,`Updated ${E(ago(F.at))}`)}${bar}${await fantasyView(sport,F,v)}<p class="bmut bfoot">Projections: BFS (tested blend of the season, the last 15 days and ESPN's projection). Ownership, ADP and injuries: ESPN. Tap a player for his fantasy card.</p>`};
document.addEventListener('click',e=>{const b=e.target.closest('[data-fv]');if(!b)return;st.fview=b.dataset.fv;B.refresh()});

// ---------------------------------------------------------------- a BFS story, opened
const KIND={chase:'Record Watch',case:'Award case',close:'Model: close games',poisson:'Model: Poisson',regress:'Model: regression',news:'News explainer',deep:'Deep dive',perf:'Big game',season:'The season',power:'Power Rankings',streak:'Streak check',skid:'Streak check',luck:'Luck report',upset:'Upset',preview:'Game preview',poll:'BFS vs the poll',player:'Player form',recap:'Fight recap',belts:'Belt tracker',sim:'Season projection',calib:'Accuracy check',corr:'What wins',home:'Home and road',quad:'Offense vs defense',turn:'Turning point',sched:'Schedule ahead',market:'BFS vs Vegas',conf:'Conference strength',profile:'Player profile'};
B.KIND=KIND;
B.showStory=async id=>{B.ov('<div class="bload">Loading…</div>','story');const S=await B.data('stories');const s=(S&&S.stories||[]).find(x=>x.id===id);
 if(!s){B.ov('<div class="panel">That story is no longer available.</div>','story');return}
 const D=SP[s.sport]&&SP[s.sport].team?await B.data(s.sport):null;
 // every chart in an article gets a folded 'How to read this chart' box: the data job writes one worked from the chart's own
 // numbers; a chart without one (an older story) gets this general version for its type
 const GUIDE={line:['Left to right is the calendar; up and down is the value named on the axis. Each line is one team or series, and the label at its right end gives its latest value.'],
  bars:['Each bar is one game or one item, in order from left to right. Its height is the number named in the title; bars below the zero line are negative. Hover or tap a bar for details.'],
  scatter:['Each dot is one team or player, placed by two numbers: the one named under the chart (left to right) and the one on the side (down to up). Dots far from the crowd are the unusual ones.'],
  dumbbell:['Each row compares two numbers for the same thing, drawn as two dots joined by a line; the key shows which dot is which. The longer the line, the bigger the change.'],
  cbar:['Each bar starts at the center line (zero) and grows right for a positive number or left for a negative one. Longer bars are bigger effects.'],
  versus:['Each row is one measure, one side on the left and the other on the right. The longer bar is the better number in that row.'],
  odds:['The bar is split into parts that add up to 100%, one for each result. The wider a part, the likelier that result.'],
  odds2:['Each bar is one measure; longer bars are bigger numbers.'],hbar:['Each bar is one measure; longer bars are bigger numbers.'],
  range:['Each row is one team: the bar is the range of likely results and the dot the middle one.'],
  calib:['Each dot is a group of games with similar predicted chances. Left to right is the chance BFS gave; down to up is how often it happened. Dots on the diagonal mean the chances were right.'],
  pctl:['Each bar is a percentile: the share of players this one beats in that category. 50 is the middle; 90 beats 90 out of 100.'],
  fight:['Each row is one bout. The bar shows the chance for the first-named fighter, measured from the 50% line in the middle.'],
  dist:['Left to right are the possible outcomes; each bar is how likely that outcome is under the model, and the bars add up to 100%. Dots, where shown, are a second set of chances to compare.'],
  waterfall:['Read top to bottom: each bar starts where the one above it ended. Green bars to the right add, red bars to the left subtract, and the bold bar at the bottom is the total.'],
  box:['Every dot is one game. The box holds the middle half of the games, the line inside it is the median, and the whiskers reach the 10th and 90th percentile. A triangle marks the game the story is about.'],
  heat:['Each row is one team and each column a date. Green is better than average and red worse; the stronger the color, the further from average.']};
 const withGuides=B=>{const out=[];B.forEach((b,i)=>{out.push(b);if(!b.chart)return;let has=false;for(const n of B.slice(i+1)){if(n.chart||n.table)break;if(n.learn&&/read/i.test(n.learn.t||'')){has=true;break}}
  if(!has&&GUIDE[b.chart.type])out.push({learn:{t:'How to read this chart',p:GUIDE[b.chart.type].concat(b.chart.note?[]:[]),fold:true}})});return out};
 const blk=b=>{if(b.h)return b.lvl===4?`<h4 class="btalk">${E(b.h)}</h4>`:`<h3>${E(b.h)}</h3>`;
  if(b.learn)return b.learn.fold?`<details class="blearn"><summary>${E(b.learn.t)}</summary>${(b.learn.p||[]).map(x=>`<p>${md(x)}</p>`).join('')}</details>`:`<aside class="blearn"><b>${E(b.learn.t)}</b>${(b.learn.p||[]).map(x=>`<p>${md(x)}</p>`).join('')}</aside>`;
  if(b.hook)return `<p class="bhook">${md(b.p)}</p>`;if(b.kick)return `<p class="bkick">${md(b.p)}</p>`;
  if(b.terms)return `<dl class="bterms"><div class="btt">Key terms</div>${b.terms.map(([k,v])=>`<div><dt>${E(k)}</dt><dd>${E(v)}</dd></div>`).join('')}</dl>`;if(b.p)return `<p>${md(b.p)}</p>`;if(b.q)return `<blockquote class="bq">${md(b.q)}</blockquote>`;if(b.chart)return BFSC.draw(b.chart);
  if(b.news)return `<ol class="bnews">${b.news.map(x=>{const u=/^https?:\/\//i.test(x.u||'')?x.u:'';const d=new Date(x.d);const when=isNaN(d)?'':d.toLocaleString('en-US',x.dd?{timeZone:'America/New_York',month:'short',day:'numeric'}:{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+(x.dd?'':' ET');
   const tag=x.k==='firm'?'<em class="bnk firm">Confirmed</em>':x.k==='report'?'<em class="bnk rep">Report</em>':'';
   return `<li><div class="bnm"><time>${E(when)}</time><b>${E(x.s||'')}</b>${tag}</div>${u?`<a href="${E(u)}" target="_blank" rel="noopener noreferrer nofollow">${E(x.hl||'')}</a>`:`<span>${E(x.hl||'')}</span>`}</li>`}).join('')}</ol>`;
  if(b.stats)return `<div class="bstat">${b.stats.map(x=>`<div><small>${E(x[0])}</small><b>${E(x[1])}</b>${x[2]?`<small>${E(x[2])}</small>`:''}</div>`).join('')}</div>`;
  if(b.table)return `<div class="btw"><table class="bxt"><thead><tr>${b.table.cols.map((c,j)=>`<th class="${(b.table.hm||[]).includes(j)?'hm':''}">${E(c)}</th>`).join('')}</tr></thead><tbody>${b.table.rows.map((r,i)=>`<tr>${r.map((v,j)=>`<td class="${(b.table.hm||[]).includes(j)?'hm':''}">${j===(b.table.tcol==null?2:b.table.tcol)&&b.table.teams&&D&&D.teams[b.table.teams[i]]?`<a class="btm2" href="#team/${s.sport}/${E(b.table.teams[i])}">${tLogo(D,b.table.teams[i])} ${E(v)}</a>`:E(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;return ''};
 const tm=s.team&&D&&D.teams[s.team];const words=(s.blocks||[]).map(b=>b.p||(b.learn?(b.learn.p||[]).join(' '):'')).filter(Boolean).reduce((n,t)=>n+t.split(/\s+/).length,0);
 B.ov(`<article class="bart"><div class="bsp">${E((SP[s.sport]||{}).n||s.sport)} · ${E(KIND[s.kind]||'Analysis')}</div><h1>${E(s.title)}</h1>${s.dek?`<p class="bdek">${E(s.dek)}</p>`:''}
 <div class="bby"><span class="bbyl">BFS</span><span><b>BFS Data Desk</b><small class="bmut">${E(new Date(s.first||s.at).toLocaleDateString(undefined,{month:'long',day:'numeric',year:'numeric'}))} · ${Math.max(1,Math.round(words/220))} min read${s.at!==(s.first||s.at)?` · updated ${E(ago(s.at))}`:''}</small></span></div>
 ${s.player?`<div class="bph">${face(s.player.hs,s.player.n)}<b>${E(s.player.n)}</b></div>`:tm?`<a class="bph" href="#team/${s.sport}/${E(s.team)}">${tLogo(D,s.team)}<b>${E(tm.n)}</b><small class="bmut">BFS Power ${sg(tm.P)} · ${ord(tm.rk)}</small></a>`:''}
 ${withGuides(s.blocks||[]).map(blk).join('')}<p class="bmut bfoot">${s.kind==='news'?'Headlines are quoted exactly as each outlet published them and link to the original. Every number was computed by BFS from the game data.':'Every number here was computed by BFS from the game data and checked against it before publishing. Charts are drawn from the same numbers.'}</p></article>`,'story')};

// ---------------------------------------------------------------- UFC
const fhs=id=>`https://a.espncdn.com/i/headshots/mma/players/full/${id}.png`;
function fighter(M,id,p){const f=M.fighters[id]||{n:'?'};return `<a class="bfx" href="#fighter/${E(id)}">${face(fhs(id),f.n)}<span><b>${E(f.n)}</b><small class="bmut">${f.flag?`<img class="bflag" src="${E(f.flag)}" alt="${E(f.country||'')}" onerror="this.style.display='none'">`:''}${E(f.rec||'')} · ${Math.round(f.elo||1500)}</small></span>${p!=null?`<em>${pc(p)}</em>`:''}</a>`}
B.render.events=async()=>{const M=await B.data('mma');if(!M)return '<div class="panel">UFC data is not available right now.</div>';const t=M.model.test||{};
 const card=(e,done)=>`<div class="panel bevent"><h3>${E(e.name)} <small class="bmut">${E(new Date(e.date).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}))}${e.venue?' · '+E(e.venue):''}</small></h3>${e.bouts.map(b=>`<div class="bbout${done?(b.res===1?' bxwa':b.res===0?' bxwb':''):''}"><small class="bmut">${b.strong?B.STRONG+' ':''}${E(b.wc||'')}${done&&b.m?` · ${b.m==='FIN'?'Finish':'Decision'}${b.rnd?` R${b.rnd} ${E(b.clock||'')}`:''}`:''}</small><div class="bbr">${fighter(M,b.a,b.p)}<span class="bvs">vs</span>${fighter(M,b.b,b.p==null?null:1-b.p)}</div>${done&&b.p!=null&&b.res!=null&&b.res!==.5?`<small class="bmut">BFS ${((b.p>.5)===(b.res===1))?'✓ picked the winner':'✗ upset'}</small>`:''}</div>`).join('')}</div>`;
 return `${head('UFC fights',`BFS win chances for every fight · Updated ${E(ago(M.at))}`)}
 <details class="panel bexp"><summary><b>How BFS picks UFC fights, and how often it is right</b></summary><p>Every UFC fighter gets a rating, updated after every bout since 2010 (a first UFC bout starts at 1500). A win moves it up by how surprising it was, and a finish (KO, TKO or submission) counts ${M.model.fin}× a decision.</p>
 <p>The win chance adds what else told winners from losers in past fights: age (every year younger helps, and more so once the opponent is past 33), reach, UFC experience, recent stoppage losses, the last three results, time off and a first UFC bout. Once there is a betting line BFS starts from it and adds age, the one thing that made the line better in testing.</p>
 ${t.by?`<p>Tested on ${t['BFS with the line'].bouts.toLocaleString()} fights from ${t.years[0]} to ${t.years[1]}, each year predicted from earlier years only:</p><div class="btw"><table class="bxt"><thead><tr><th>Method</th><th>Picked right</th><th class="hm">Log loss (lower is better)</th></tr></thead><tbody>${['BFS with the line','Betting line alone','BFS without a line','Rating alone'].map((k,i)=>`<tr class="${i?'':'bxme'}"><td>${k}</td><td>${(t[k].picked*100).toFixed(1)}%</td><td class="hm">${t[k].logloss}</td></tr>`).join('')}</tbody></table></div>
 <p>${B.STRONG} goes on fights where BFS gives somebody ${pc(M.model.strong)} or more. Those were right <b>${t.strong[0].toLocaleString()} of ${t.strong[1].toLocaleString()}</b> times (${(t.strong[0]/t.strong[1]*100).toFixed(1)}%).${M.year&&M.year.bouts?` This year so far: ${(M.year.picked*100).toFixed(1)}% of all ${M.year.bouts} fights.`:''}</p>`:''}</details>
 ${(M.upcoming||[]).length?'<h3>Coming up</h3>'+M.upcoming.map(e=>card(e,false)).join(''):'<div class="panel">No upcoming UFC events on ESPN\'s schedule yet.</div>'}<h3>Recent results</h3>${(M.recent||[]).map(e=>card(e,true)).join('')}`};
B.render.rankings=async()=>{const M=await B.data('mma');if(!M)return '<div class="panel">UFC data is not available right now.</div>';const divs=Object.keys(M.divisions);const dv=divs.includes(st.mdiv)?st.mdiv:'p4p';
 setTimeout(()=>document.querySelectorAll('#hubbody [data-dv]').forEach(b=>b.onclick=()=>{st.mdiv=b.dataset.dv;B.refresh()}),0);
 const L=dv==='p4p'?M.p4p:M.divisions[dv];
 return `${head('BFS UFC rankings','Active fighters (a UFC bout in the last two years), by BFS rating')}<div class="pills bwrap"><button data-dv="p4p" class="${dv==='p4p'?'on':''}">Pound for pound</button>${divs.map(d=>`<button data-dv="${E(d)}" class="${d===dv?'on':''}">${E(d)}</button>`).join('')}</div>
 <div class="btw"><table class="bxt"><thead><tr><th>#</th><th>Fighter</th><th>Record</th><th>Rating</th><th class="hm">UFC</th><th class="hm">Streak</th><th class="hm">Last fight</th>${dv==='p4p'?'<th class="hm">Division</th>':''}</tr></thead><tbody>${L.map((id,i)=>{const f=M.fighters[id]||{};return `<tr><td class="bxr">${i+1}</td><td class="bpl"><a href="#fighter/${E(id)}">${face(fhs(id),f.n)}<span>${E(f.n)}${f.flag?` <img class="bflag" src="${E(f.flag)}" alt="${E(f.country||'')}" onerror="this.style.display='none'">`:''}</span></a></td><td>${E(f.rec||'')}</td><td class="bpw">${Math.round(f.elo)}</td><td class="hm">${f.w}-${f.l}</td><td class="hm">${E(f.strk||'')}</td><td class="hm">${E(f.last||'')}</td>${dv==='p4p'?`<td class="hm">${E(f.wc||'')}</td>`:''}</tr>`}).join('')}</tbody></table></div>
 <p class="bmut bfoot">Pound for pound compares ratings across divisions, which only meet when fighters move weight, so read it as a guide. Data: ESPN. Photos: ESPN.</p>`};
B.showFighter=async id=>{const M=await B.data('mma');const f=M&&M.fighters[id];if(!f){B.ov('<div class="panel">Fighter not found.</div>');return}
 B.ov(`<div class="tmh">${face(fhs(id),f.n)}<div><h2>${E(f.n)}</h2><div class="bmut">${f.flag?`<img class="bflag" src="${E(f.flag)}" alt="" onerror="this.style.display='none'">`:''} ${E(f.country||'')} · ${E(f.wc||'')} · ${E(f.rec||'')}</div></div><div class="tmp"><b>${Math.round(f.elo)}</b><small>BFS rating</small></div></div>
 <div class="bstat"><div><small>UFC record</small><b>${f.w}-${f.l}</b></div><div><small>Streak</small><b>${E(f.strk||'–')}</b></div><div><small>Last fight</small><b>${E(f.last||'–')}</b></div>${f.dob?`<div><small>Age</small><b>${Math.floor((Date.now()-new Date(f.dob))/315576e5)}</b></div>`:''}${f.reach?`<div><small>Reach</small><b>${Math.round(f.reach/2.54)}"</b></div>`:''}</div>
 ${(f.hist||[]).length>1?BFSC.draw({type:'line',title:'BFS rating after each UFC bout',y:'rating',series:[{name:f.n.split(' ').slice(-1)[0],color:'#d24',pts:f.hist}]}):''}`,'team')};

// ---------------------------------------------------------------- Boxing
B.render.champs=async()=>{const X=await B.data('boxing');if(!X)return '<div class="panel">Boxing data is not available right now.</div>';const w=st.bw==='women'?'women':'men';
 setTimeout(()=>document.querySelectorAll('#hubbody [data-bw]').forEach(b=>b.onclick=()=>{st.bw=b.dataset.bw;B.refresh()}),0);
 const L=X[w]||[];const badge={undisputed:'Undisputed',unified:'Unified',split:'Split'};
 return `<div class="bday"><h2>World champions</h2><div class="pills"><button data-bw="men" class="${w==='men'?'on':''}">Men</button><button data-bw="women" class="${w==='women'?'on':''}">Women</button></div></div>
 <p class="bmut">The four major sanctioning bodies (WBA, WBC, IBF, WBO) and The Ring magazine. Undisputed = one fighter holds all four major belts; unified = two or three.</p>
 <div class="bgrid2">${L.map(d=>`<div class="panel bdiv"><h3>${E(d.div)} <i class="bst ${d.status}">${badge[d.status]}</i></h3>${['WBA','WBC','IBF','WBO','The Ring'].map(b=>`<div class="bbelt"><small>${b}</small><span>${(d.champs[b]||[]).map(c=>`<b>${E(c.name)}</b>${c.note?` <small class="bmut">${E(c.note)}</small>`:''}${c.rec?` <small class="bmut">${E(c.rec)}</small>`:''}`).join('<br>')||'<span class="bmut">Vacant</span>'}</span></div>`).join('')}</div>`).join('')}</div>
 <p class="bmut bfoot">${E(X.credit||'')} Boxing has no free, open results database, so BFS publishes no boxing rating model rather than a less accurate one.</p>`};
})();

/* BFS fantasy for the NBA, NHL and MLB (the NFL has its own tools): Start / Sit, Waivers, Trades, Draft (board and a mock
   draft against AI teams), My League (ESPN and Sleeper import, or paste a roster) and Learn. Every number comes from
   data/<sport>_fantasy.json (BFS's tested projections, ESPN's rostered % and ADP) and data/<sport>.json (each team's
   remaining schedule and defense). The rankings page itself is B.render.fantasy in bfs_views.js. */
(()=>{
const B=BFS,SP=B.SP,E=BFSC.esc,st=B.st,$=id=>document.getElementById(id);
const f1=(v,d=1)=>v==null||!isFinite(v)?'–':(+v).toFixed(d),sg=(v,d=1)=>v==null?'–':(v>0?'+':'')+(+v).toFixed(d);
const hs=(s,id)=>`https://a.espncdn.com/i/headshots/${SP[s].hs}/players/full/${id}.png`;
const face=(src,n)=>`<span class="bface"><img src="${E(src)}" alt="" loading="lazy" onerror="this.remove()"><i>${E((n||'?').split(' ').map(x=>x[0]).slice(0,2).join(''))}</i></span>`;
const LS=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');localStorage.setItem(k,JSON.stringify(v));if(window.__accDirty)window.__accDirty(k)}catch(e){return null}};
const GL={nba:{all:'Players'},nhl:{sk:'Skaters',g:'Goalies'},mlb:{bat:'Hitters',pit:'Pitchers'}};
const T0=Date.UTC(2000,0,1)/864e5,nowT=()=>Date.now()/864e5-T0;

async function load(sport){const [F,D]=await Promise.all([B.data(sport+'_fantasy'),B.data(sport)]);if(!F)return null;
 // games each team plays in the next 7 days, and the average defense it faces (from BFS's schedule and team ratings)
 const t0=nowT(),wk={},opp={};((D&&D.rest)||[]).forEach(([t,h,a,post])=>{if(post||t<t0-.2||t>t0+7)return;[[h,a],[a,h]].forEach(([x,o])=>{wk[x]=(wk[x]||0)+1;(opp[x]=opp[x]||[]).push(o)})});
 const T=(D&&D.teams)||{},od=id=>{const L=opp[id]||[];if(!L.length)return null;return L.reduce((s,o)=>s+((T[o]||{}).def||0),0)/L.length};
 const P=F.players.map(p=>Object.assign({},p,{wk:wk[p.tid]||0,od:od(p.tid),wkp:(p.fp||0)*(wk[p.tid]||0),trend:p.fp_l15!=null&&p.fp_s!=null?p.fp_l15-p.fp_s:null}));
 return {F,D,P,by:Object.fromEntries(P.map(p=>[String(p.id),p])),inS:F.mode==='in',grps:[...new Set(P.map(p=>p.grp))]}}
const injT=p=>p.inj?`<i class="binj" title="${E(p.inj)}">${E(String(p.inj).replace(/_/g,' ').slice(0,3).toUpperCase())}</i>`:'';
const who=(s,p,sub)=>`<td class="bpl">${face(hs(s,p.id),p.n)}<span><a href="#pl/${s}/${E(p.id)}">${E(p.n)}</a> ${injT(p)}<small class="bmut">${E(p.tm||'')} ${E((p.el&&p.el.length?p.el:[p.pos]).join(', '))}${sub?' · '+sub:''}</small></span></td>`;
const offseason=(X,s,what)=>!X.inS?`<div class="bxnote">The ${E(SP[s].n)} season has not started: ${what} come back when games are on. Until then, the Draft board and the mock draft use BFS's ${E(X.F.label||'projections')}.</div>`:'';
const grpPills=(X,s,key)=>X.grps.length>1?`<div class="pills btog">${X.grps.map(g=>`<button type="button" class="${(st[key]||X.grps[0])===g?'on':''}" onclick="BFS.st['${key}']='${g}';BFS.refresh()">${E((GL[s]||{})[g]||g)}</button>`).join('')}</div>`:'';
const head=(t,sub)=>`<div class="bday"><h2>${t}</h2>${sub?`<span class="bmut">${sub}</span>`:''}</div>`;
function picker(id,X,s,ph){return `<div class="gpin fpick"><input id="${id}" placeholder="${E(ph)}" autocomplete="off"><div class="gpac" id="${id}_ac"></div></div>`}
function wirePicker(id,X,onPick){setTimeout(()=>{const q=$(id),ac=$(id+'_ac');if(!q)return;q.oninput=()=>{const v=q.value.toLowerCase().trim();ac.innerHTML=v.length<2?'':X.P.filter(p=>p.n.toLowerCase().includes(v)).slice(0,7).map(p=>`<button type="button" data-id="${E(p.id)}">${E(p.n)} <small>${E(p.tm||'')} ${E(p.pos||'')}</small></button>`).join('');
 ac.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>{q.value='';ac.innerHTML='';onPick(X.by[b.dataset.id])})}},0)}

// ---------------------------------------------------------------- my roster (from My League, or picked by hand)
const rosterKey=s=>'bfs_lg_'+s;
function myRoster(s,X){const L=LS(rosterKey(s));if(!L||!L.ids)return [];return L.ids.map(id=>X.by[String(id)]).filter(Boolean)}

// ---------------------------------------------------------------- Start / Sit
B.render.fstart=async sport=>{const X=await load(sport);if(!X)return '<div class="panel">Fantasy data is not available right now.</div>';
 const g=st.fsg||X.grps[0],mine=myRoster(sport,X),cmp=(st.fcmp&&st.fcmp[sport])||[];
 const L=X.P.filter(p=>p.grp===g&&p.wk>0&&!/OUT|INJURY_RESERVE|SUSPENSION/.test(p.inj||'')).sort((a,b)=>b.wkp-a.wkp).slice(0,60);
 const why=p=>{const r=[];if(p.wk>=4)r.push(`${p.wk} games`);else if(p.wk<=2)r.push(`only ${p.wk} game${p.wk===1?'':'s'}`);if(p.trend!=null&&Math.abs(p.trend)>=(sport==='nba'?3:.5))r.push(p.trend>0?'hot lately':'cold lately');if(p.od!=null&&Math.abs(p.od)>=(sport==='nba'?1.5:.15))r.push(p.od<0?'soft defenses':'tough defenses');if(p.inj)r.push(String(p.inj).replace(/_/g,' ').toLowerCase());return r.join(' · ')};
 const rank=ps=>ps.slice().sort((a,b)=>b.wkp-a.wkp);
 const cmpHtml=cmp.length?`<div class="fcmp">${rank(cmp.map(id=>X.by[id]).filter(Boolean)).map((p,i)=>`<div class="fcmpc${i===0?' win':''}">${face(hs(sport,p.id),p.n)}<b>${E(p.n)}</b><small>${E(p.tm||'')} · ${p.wk} game${p.wk===1?'':'s'} this week</small><span class="fcv">${f1(p.wkp,1)}</span><small>projected this week (${f1(p.fp)} a game)</small><small class="bmut">${E(why(p))||'&nbsp;'}</small><button class="ghost" type="button" data-fcx="${E(p.id)}">Remove</button>${i===0?'<em>Start</em>':''}</div>`).join('')}</div>`:'<p class="bmut">Add two or more players to compare them for this week.</p>';
 setTimeout(()=>{document.querySelectorAll('[data-fcx]').forEach(b=>b.onclick=()=>{st.fcmp[sport]=cmp.filter(x=>x!==b.dataset.fcx);B.refresh()})},0);
 wirePicker('fcq',X,p=>{st.fcmp=st.fcmp||{};const c=(st.fcmp[sport]||[]).filter(x=>x!==String(p.id));c.push(String(p.id));st.fcmp[sport]=c.slice(-5);B.refresh()});
 return `${offseason(X,sport,'weekly start / sit calls')}${head(`${E(SP[sport].n)} Start / Sit`,'This week = the next 7 days. Projection = BFS fantasy points a game × games scheduled.')}
 <div class="panel"><h3>Who should I start?</h3>${picker('fcq',X,sport,'Add a player to compare')}${cmpHtml}${mine.length?`<p class="bmut">Your roster (from My League), best this week first: ${rank(mine).slice(0,12).map(p=>`<a href="#pl/${sport}/${E(p.id)}">${E(p.n)}</a> ${f1(p.wkp,0)}`).join(' · ')}</p>`:''}</div>
 ${grpPills(X,sport,'fsg')}
 <div class="btw"><table class="bxt bfan"><thead><tr><th>#</th><th>Player</th><th>This week</th><th class="hm">Games</th><th class="hm">Per game</th><th class="hm" title="Last 15 days minus season average">Trend</th><th class="hm" title="Average BFS defense rating of this week's opponents (negative = softer)">Opp. D</th><th class="hm">Own</th></tr></thead>
 <tbody>${L.map((p,i)=>`<tr><td class="bxr">${i+1}</td>${who(sport,p,why(p))}<td class="bpw">${f1(p.wkp,1)}</td><td class="hm">${p.wk}</td><td class="hm">${f1(p.fp)}</td><td class="hm ${p.trend>0?'bxw':p.trend<0?'bxl':''}">${sg(p.trend)}</td><td class="hm">${sg(p.od,2)}</td><td class="hm">${p.own!=null?Math.round(p.own)+'%':''}</td></tr>`).join('')||'<tr><td colspan="8">No games scheduled in the next 7 days.</td></tr>'}</tbody></table></div>`};

// ---------------------------------------------------------------- Waivers
B.render.fwaiver=async sport=>{const X=await load(sport);if(!X)return '<div class="panel">Fantasy data is not available right now.</div>';
 const g=st.fwg||X.grps[0],cut=st.fwcut||50,tab=st.fwt||'best',mine=new Set(myRoster(sport,X).map(p=>String(p.id)));
 let L=X.P.filter(p=>p.grp===g&&(p.own==null||p.own<=cut)&&!mine.has(String(p.id))&&!/OUT|INJURY_RESERVE|SUSPENSION/.test(p.inj||''));
 const key={best:p=>p.ros!=null?p.ros:p.fp,hot:p=>p.trend==null?-99:p.trend,stream:p=>p.wkp,cat:p=>Math.max(...Object.values(p.z||{0:0}).map(Number))}[tab];
 L=L.sort((a,b)=>key(b)-key(a)).slice(0,50);
 const topCat=p=>{const z=Object.entries(p.z||{}).sort((a,b)=>b[1]-a[1])[0];return z?`${z[0]} ${sg(z[1],1)}`:''};
 setTimeout(()=>{document.querySelectorAll('[data-fwt]').forEach(b=>b.onclick=()=>{st.fwt=b.dataset.fwt;B.refresh()});const c=$('fwcut');if(c)c.onchange=()=>{st.fwcut=+c.value;B.refresh()}},0);
 return `${offseason(X,sport,'waiver pickups')}${head(`${E(SP[sport].n)} Waivers`,`Players rostered in ${cut}% of ESPN leagues or fewer${mine.size?', minus your roster':''}`)}
 <div class="pills btog">${[['best','Best available'],['hot','Hot lately'],['stream','Streamers this week'],['cat','Category specialists']].map(([k,n])=>`<button type="button" data-fwt="${k}" class="${tab===k?'on':''}">${n}</button>`).join('')}<select id="fwcut" class="lbsel">${[10,25,50,75].map(v=>`<option value="${v}"${v===cut?' selected':''}>≤ ${v}% rostered</option>`).join('')}</select></div>${grpPills(X,sport,'fwg')}
 <p class="bmut">${{best:'Ranked by BFS rest-of-season points (projection × games left).',hot:'Ranked by the last 15 days against the season average: who is playing above their norm right now.',stream:'Ranked by points projected for the next 7 days: the most games and the best per-game projection.',cat:'Ranked by each player\'s best single category (z-score against rostered players), for category leagues.'}[tab]}</p>
 <div class="btw"><table class="bxt bfan"><thead><tr><th>#</th><th>Player</th><th>${tab==='hot'?'Trend':tab==='stream'?'This week':tab==='cat'?'Best category':'Rest of season'}</th><th class="hm">Per game</th><th class="hm">Games left</th><th class="hm">Own</th></tr></thead>
 <tbody>${L.map((p,i)=>`<tr><td class="bxr">${i+1}</td>${who(sport,p)}<td class="bpw">${tab==='hot'?sg(p.trend):tab==='stream'?`${f1(p.wkp,0)} <small class="bmut">(${p.wk} g)</small>`:tab==='cat'?E(topCat(p)):f1(p.ros,0)}</td><td class="hm">${f1(p.fp)}</td><td class="hm">${p.left??''}</td><td class="hm">${p.own!=null?Math.round(p.own)+'%':''}</td></tr>`).join('')||'<tr><td colspan="6">Nobody fits these filters.</td></tr>'}</tbody></table></div>`};

// ---------------------------------------------------------------- Trades
B.render.ftrade=async sport=>{const X=await load(sport);if(!X)return '<div class="panel">Fantasy data is not available right now.</div>';
 const T=(st.ftr&&st.ftr[sport])||{give:[],get:[]};st.ftr=st.ftr||{};st.ftr[sport]=T;
 const val=p=>p.ros!=null?p.ros:(p.fp||0)*(p.left||0);
 const side=k=>T[k].map(id=>X.by[id]).filter(Boolean);
 const sum=L=>L.reduce((s,p)=>s+val(p),0),zsum=(L,c)=>L.reduce((s,p)=>s+((p.z||{})[c]||0),0);
 const G=side('give'),R=side('get'),vg=sum(G),vr=sum(R),cats=[...new Set([...G,...R].flatMap(p=>Object.keys(p.z||{})))];
 let verdict='';if(G.length&&R.length){const d=(vr-vg)/Math.max(vg,vr,1);verdict=Math.abs(d)<.08?['Fair trade','Within 8% on rest-of-season points.','fair']:d>0?['You win this one',`You get ${Math.round(d*100)}% more rest-of-season points.`,'win']:['You lose this one',`You give up ${Math.round(-d*100)}% more than you get.`,'lose'];
  const roster=Math.abs(G.length-R.length);if(roster)verdict[1]+=` Note: ${G.length>R.length?'you get':'you give'} ${roster} fewer player${roster>1?'s':''}, so ${G.length>R.length?'a free roster spot to fill from waivers':'you will need to drop someone'}.`}
 const list=(k,L)=>L.map(p=>`<div class="ftp">${face(hs(sport,p.id),p.n)}<span><b>${E(p.n)}</b><small>${E(p.tm||'')} · ${f1(p.fp)}/g · ${f1(val(p),0)} rest of season</small></span><button class="ghost" type="button" data-ftx="${k}:${E(p.id)}">×</button></div>`).join('')||'<p class="bmut">Add players.</p>';
 wirePicker('ftg',X,p=>{T.give=T.give.filter(x=>x!==String(p.id)).concat(String(p.id));B.refresh()});wirePicker('ftr',X,p=>{T.get=T.get.filter(x=>x!==String(p.id)).concat(String(p.id));B.refresh()});
 setTimeout(()=>document.querySelectorAll('[data-ftx]').forEach(b=>b.onclick=()=>{const [k,id]=b.dataset.ftx.split(':');T[k]=T[k].filter(x=>x!==id);B.refresh()}),0);
 const top=X.P.slice().sort((a,b)=>val(b)-val(a)).slice(0,100);
 return `${offseason(X,sport,'trade values')}${head(`${E(SP[sport].n)} Trade Analyzer`,'Rest-of-season value = BFS points a game × games left; categories in z-scores')}
 <div class="ftr"><div class="panel"><h3>You give</h3>${picker('ftg',X,sport,'Add a player you give')}${list('give',G)}<b class="ftv">${f1(vg,0)}</b></div><div class="panel"><h3>You get</h3>${picker('ftr',X,sport,'Add a player you get')}${list('get',R)}<b class="ftv">${f1(vr,0)}</b></div></div>
 ${verdict?`<div class="fverd ${verdict[2]}"><b>${verdict[0]}</b><span>${verdict[1]}</span></div>`:''}
 ${verdict&&cats.length?`<div class="btw"><table class="bxt"><thead><tr><th>Category</th><th>You give</th><th>You get</th><th>Change</th></tr></thead><tbody>${cats.map(c=>{const a=zsum(G,c),b=zsum(R,c);return `<tr><td>${E(c)}</td><td>${sg(a)}</td><td>${sg(b)}</td><td class="${b-a>0?'bxw':b-a<0?'bxl':''}">${sg(b-a)}</td></tr>`}).join('')}</tbody></table></div><p class="bmut">For category leagues: the sum of each side's z-scores per category (how far above an average rostered player).</p>`:''}
 <h3>Trade value chart</h3><div class="btw"><table class="bxt bfan"><thead><tr><th>#</th><th>Player</th><th>Value</th><th class="hm">Per game</th><th class="hm">Games left</th></tr></thead><tbody>${top.map((p,i)=>`<tr><td class="bxr">${i+1}</td>${who(sport,p)}<td class="bpw">${f1(val(p),0)}</td><td class="hm">${f1(p.fp)}</td><td class="hm">${p.left??''}</td></tr>`).join('')}</tbody></table></div>`};

// ---------------------------------------------------------------- Draft: the board and a mock draft against AI teams
B.render.fdraft=async sport=>{const X=await load(sport);if(!X)return '<div class="panel">Fantasy data is not available right now.</div>';
 const val=p=>p.ros!=null?p.ros:p.fp||0,M=st.mock&&st.mock.s===sport?st.mock:null;
 const pool=X.P.filter(p=>p.adp!=null||p.ros!=null).sort((a,b)=>val(b)-val(a)).slice(0,300).map((p,i)=>Object.assign(p,{brk:i+1}));
 if(M)return mockView(sport,X,M,pool,val);
 const board=pool.slice(0,200).map(p=>Object.assign({},p,{gap:p.adp!=null?p.adp-p.brk:null}));
 const steals=board.filter(p=>p.gap!=null&&p.gap>=15).sort((a,b)=>b.gap-a.gap).slice(0,8),reaches=board.filter(p=>p.gap!=null&&p.gap<=-15).sort((a,b)=>a.gap-b.gap).slice(0,8);
 const chip=(p,cls)=>`<a class="fchip ${cls}" href="#pl/${sport}/${E(p.id)}"><b>${E(p.n)}</b><small>BFS ${p.brk} · ADP ${Math.round(p.adp)}</small></a>`;
 return `${head(`${E(SP[sport].n)} Draft`,X.inS?'Rest-of-season board (for leagues drafting now or re-drafting)':'Next season\'s board')}
 <div class="panel fmockset"><h3>Mock draft</h3><p class="bmut">Draft against AI teams that pick from ESPN's average draft position with a little randomness, the way real drafters do. BFS grades your team at the end.</p>
 <label>Teams <select id="mkt">${[8,10,12,14].map(n=>`<option${n===10?' selected':''}>${n}</option>`).join('')}</select></label> <label>Your pick <select id="mks">${Array.from({length:14},(_,i)=>`<option${i===4?' selected':''}>${i+1}</option>`).join('')}</select></label> <label>Rounds <select id="mkr">${[8,10,13,15].map(n=>`<option${n===13?' selected':''}>${n}</option>`).join('')}</select></label>
 <button class="btn" type="button" onclick="BFSF.mockStart('${sport}')">Start the mock draft</button></div>
 <div class="bgrid2"><div class="panel"><h3>Steals (BFS likes them more than ADP)</h3><div class="fchips">${steals.map(p=>chip(p,'st')).join('')||'<p class="bmut">None by 15+ spots.</p>'}</div></div><div class="panel"><h3>Reaches (drafted earlier than BFS would)</h3><div class="fchips">${reaches.map(p=>chip(p,'re')).join('')||'<p class="bmut">None by 15+ spots.</p>'}</div></div></div>
 <div class="btw"><table class="bxt bfan"><thead><tr><th>BFS</th><th>Player</th><th>ADP</th><th>Value</th><th class="hm">Per game</th></tr></thead><tbody>${board.map(p=>`<tr><td class="bxr">${p.brk}</td>${who(sport,p)}<td class="${p.gap>=15?'bxw':p.gap<=-15?'bxl':''}">${p.adp!=null?Math.round(p.adp):'–'}</td><td class="bpw">${f1(val(p),0)}</td><td class="hm">${f1(p.fp)}</td></tr>`).join('')}</tbody></table></div>`};
function mockView(sport,X,M,pool,val){const taken=new Set(M.picks.map(x=>x.id)),avail=pool.filter(p=>!taken.has(String(p.id)));
 const n=M.n,me=M.slot,R=M.r,total=n*R,pickNo=M.picks.length,done=pickNo>=total;
 const team=i=>M.picks.filter(x=>x.t===i).map(x=>X.by[x.id]).filter(Boolean);
 const onClock=k=>{const r=Math.floor(k/n),i=k%n;return r%2===0?i:n-1-i};
 if(done){const tot=Array.from({length:n},(_,i)=>team(i).reduce((s,p)=>s+val(p),0)),mine=tot[me],rk=tot.filter(v=>v>mine).length+1,grade=rk===1?'A+':rk<=Math.ceil(n*.2)?'A':rk<=Math.ceil(n*.4)?'B':rk<=Math.ceil(n*.6)?'C':rk<=Math.ceil(n*.8)?'D':'F';
  return `${head('Mock draft: your grade','By BFS rest-of-season value')}<div class="fgrade"><b>${grade}</b><span>Your team projects ${ord(rk)} of ${n} (${f1(mine,0)} points).</span></div>
  <div class="btw"><table class="bxt"><thead><tr><th>Rd</th><th>Your pick</th><th>Value</th></tr></thead><tbody>${team(me).map((p,i)=>`<tr><td>${i+1}</td><td><a href="#pl/${sport}/${E(p.id)}">${E(p.n)}</a> <small class="bmut">${E(p.tm||'')} ${E(p.pos||'')}</small></td><td>${f1(val(p),0)}</td></tr>`).join('')}</tbody></table></div>
  <div class="pgbtns"><button class="btn" type="button" onclick="BFSF.mockStart('${sport}',true)">Draft again</button><button class="ghost" type="button" onclick="BFS.st.mock=null;BFS.refresh()">Back to the board</button></div>`}
 const mineNow=onClock(pickNo)===me;
 return `${head(`Mock draft: pick ${pickNo+1} of ${total}`,mineNow?'You are on the clock':'')}
 <div class="fmockgrid"><div><h3>Best available</h3><div class="btw"><table class="bxt bfan"><tbody>${avail.slice(0,40).map(p=>`<tr><td class="bxr">${p.brk}</td>${who(sport,p,`ADP ${p.adp!=null?Math.round(p.adp):'–'}`)}<td class="bpw">${f1(val(p),0)}</td><td><button class="btn" type="button" data-mk="${E(p.id)}"${mineNow?'':' disabled'}>Draft</button></td></tr>`).join('')}</tbody></table></div></div>
 <div><h3>Your team</h3><ol class="fmine">${team(me).map(p=>`<li>${E(p.n)} <small class="bmut">${E(p.pos||'')}</small></li>`).join('')||'<li class="bmut">No picks yet</li>'}</ol><h3>Last picks</h3><ol class="fmine">${M.picks.slice(-8).reverse().map(x=>{const p=X.by[x.id];return `<li>${x.t===me?'<b>You</b>':'Team '+(x.t+1)}: ${E(p?p.n:'?')}</li>`}).join('')}</ol></div></div>
 <button class="ghost" type="button" onclick="BFS.st.mock=null;BFS.refresh()">Quit the mock</button>`}
const ord=n=>n+(n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'})[n%10]||'th');
async function aiRun(sport){const M=st.mock;if(!M)return;const X=await load(sport);const val=p=>p.ros!=null?p.ros:p.fp||0;
 const pool=X.P.filter(p=>p.adp!=null||p.ros!=null).sort((a,b)=>val(b)-val(a)).slice(0,300);
 const total=M.n*M.r,onClock=k=>{const r=Math.floor(k/M.n),i=k%M.n;return r%2===0?i:M.n-1-i};
 while(M.picks.length<total&&onClock(M.picks.length)!==M.slot){const taken=new Set(M.picks.map(x=>x.id));
  // an AI drafter: ESPN ADP (or BFS rank) plus noise, choosing among the top few still on the board
  const av=pool.filter(p=>!taken.has(String(p.id))).map(p=>({p,k:(p.adp!=null?p.adp:300)+(Math.random()*2-1)*6})).sort((a,b)=>a.k-b.k);
  M.picks.push({t:onClock(M.picks.length),id:String(av[0].p.id)})}
 B.refresh()}
window.BFSF={mockStart(sport,again){const n=again&&st.mock?st.mock.n:+(($('mkt')||{}).value||10),slot=again&&st.mock?st.mock.slot:Math.min(n,+(($('mks')||{}).value||5))-1,r=again&&st.mock?st.mock.r:+(($('mkr')||{}).value||13);
 st.mock={s:sport,n,slot,r,picks:[]};aiRun(sport)}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-mk]');if(!b||!st.mock)return;st.mock.picks.push({t:st.mock.slot,id:b.dataset.mk});aiRun(st.mock.s)});

// ---------------------------------------------------------------- My League: ESPN, Sleeper (NBA) or a pasted roster
const ESPNG={nba:'fba',nhl:'fhl',mlb:'flb'};
B.render.fleague=async sport=>{const X=await load(sport);if(!X)return '<div class="panel">Fantasy data is not available right now.</div>';
 const L=LS(rosterKey(sport)),mine=myRoster(sport,X);
 const lineup=mine.slice().sort((a,b)=>b.wkp-a.wkp);
 const worst=mine.slice().sort((a,b)=>(a.ros||0)-(b.ros||0))[0];
 const adds=worst?X.P.filter(p=>p.grp===worst.grp&&(p.own==null||p.own<50)&&!mine.includes(p)&&(p.ros||0)>(worst.ros||0)).sort((a,b)=>(b.ros||0)-(a.ros||0)).slice(0,5):[];
 setTimeout(()=>{const f=$('flform');if(f)f.onsubmit=async ev=>{ev.preventDefault();const site=$('flsite').value,v=$('flid').value.trim(),msg=$('flmsg');msg.textContent='Loading…';
  try{const ids=site==='espn'?await espnRoster(sport,v,$('flteam').value.trim()):site==='sleeper'?await sleeperRoster(sport,v,X):pasted(v,X);
   if(!ids.length)throw new Error('No players found.');LS(rosterKey(sport),{site,src:site==='paste'?'':v,ids,at:Date.now()});B.refresh()}catch(err){msg.textContent=err.message||'That did not load.'}};
  const c=$('flclear');if(c)c.onclick=()=>{LS(rosterKey(sport),null);B.refresh()}},0);
 return `${head(`${E(SP[sport].n)} My League`,mine.length?`${mine.length} players from ${L.site==='espn'?'your ESPN league':L.site==='sleeper'?'Sleeper':'your list'}`:'Link your league to get your lineup, pickups and trade ideas')}
 <form class="panel" id="flform"><h3>${mine.length?'Change your league':'Link your league'}</h3><div class="flrow"><select id="flsite"><option value="espn">ESPN (league ID)</option>${sport==='nba'?'<option value="sleeper">Sleeper (username)</option>':''}<option value="paste">Yahoo or anything else (paste your roster)</option></select>
 <input id="flid" placeholder="ESPN league ID, Sleeper username, or paste player names"><input id="flteam" placeholder="Your team name (ESPN, optional)"><button class="btn" type="submit">Load</button></div>
 <p class="bmut" id="flmsg">ESPN: the number after leagueId= in your league's address (public leagues). Yahoo: open your team page, copy the roster and paste it here; BFS matches the names.</p>${mine.length?'<button class="ghost" type="button" id="flclear">Unlink</button>':''}</form>
 ${mine.length?`<div class="bgrid2"><div class="panel"><h3>Your best lineup this week</h3><ol class="fmine">${lineup.map(p=>`<li><a href="#pl/${sport}/${E(p.id)}">${E(p.n)}</a> <small class="bmut">${E(p.pos||'')} · ${p.wk} g · ${f1(p.wkp,0)} pts${p.inj?' · '+E(String(p.inj).replace(/_/g,' ').toLowerCase()):''}</small></li>`).join('')}</ol><p class="bmut">Sorted by points projected for the next 7 days. Start from the top, filling your positions.</p></div>
 <div class="panel"><h3>Pickups for your team</h3>${worst?`<p class="bmut">Your lowest rest-of-season value: <b>${E(worst.n)}</b> (${f1(worst.ros,0)}). These free agents project higher:</p><ol class="fmine">${adds.map(p=>`<li><a href="#pl/${sport}/${E(p.id)}">${E(p.n)}</a> <small class="bmut">${E(p.tm||'')} · ${f1(p.ros,0)} · ${Math.round(p.own||0)}% rostered</small></li>`).join('')||'<li class="bmut">No clear upgrade on waivers right now.</li>'}</ol>`:''}<p><a href="#s/${sport}/fwaiver">All waiver targets →</a> · <a href="#s/${sport}/ftrade">Trade analyzer →</a></p></div></div>`:''}`};
async function espnRoster(sport,id,team){const m=String(id).match(/\d{4,}/);if(!m)throw new Error('Paste your ESPN league ID (the number after leagueId=).');
 const F=await B.data(sport+'_fantasy'),yr=F.season;
 const r=await fetch(`https://lm-api-reads.fantasy.espn.com/apis/v3/games/${ESPNG[sport]}/seasons/${yr}/segments/0/leagues/${m[0]}?view=mTeam&view=mRoster`);if(!r.ok)throw new Error(r.status===401?'That league is private. In ESPN, set it to public (League settings) or paste your roster instead.':'ESPN did not return that league.');
 const d=await r.json(),T=d.teams||[];let t=T[0];if(team){const q=team.toLowerCase();t=T.find(x=>((x.name||'')+' '+(x.location||'')+' '+(x.nickname||'')+' '+(x.abbrev||'')).toLowerCase().includes(q))||t}
 if(T.length>1&&!team)throw new Error(`Found ${T.length} teams: ${T.map(x=>x.name||((x.location||'')+' '+(x.nickname||''))).join(', ')}. Type your team name too.`);
 return ((t.roster||{}).entries||[]).map(e=>String(e.playerId))}
async function sleeperRoster(sport,user,X){const u=await fetch(`https://api.sleeper.app/v1/user/${encodeURIComponent(user)}`).then(r=>r.json());if(!u||!u.user_id)throw new Error('No Sleeper user by that name.');
 const yr=new Date().getMonth()>=8?new Date().getFullYear():new Date().getFullYear()-1;const lg=await fetch(`https://api.sleeper.app/v1/user/${u.user_id}/leagues/nba/${yr}`).then(r=>r.json());if(!lg||!lg.length)throw new Error('No Sleeper NBA league this season.');
 const ros=await fetch(`https://api.sleeper.app/v1/league/${lg[0].league_id}/rosters`).then(r=>r.json());const mine=(ros||[]).find(r=>r.owner_id===u.user_id);if(!mine)throw new Error('Could not find your roster.');
 const PL=await fetch('https://api.sleeper.app/v1/players/nba').then(r=>r.json());return byNames((mine.players||[]).map(id=>PL[id]&&PL[id].full_name).filter(Boolean),X)}
const nn=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z ]/g,'').replace(/\b(jr|sr|ii|iii|iv)\b/g,'').replace(/\s+/g,' ').trim();
function byNames(names,X){const idx={};X.P.forEach(p=>{idx[nn(p.n)]=p});return names.map(n=>idx[nn(n)]).filter(Boolean).map(p=>String(p.id))}
function pasted(text,X){const idx=X.P.map(p=>[nn(p.n),p]);const t=' '+nn(text.replace(/\n/g,' '))+' ';return idx.filter(([k])=>k.length>4&&t.includes(' '+k+' ')).map(([,p])=>String(p.id)).slice(0,30)}

// ---------------------------------------------------------------- Learn
B.render.flearn=async sport=>{const F=await B.data(sport+'_fantasy');if(!F)return '<div class="panel">Fantasy data is not available right now.</div>';
 const R=(F.model||{}).rmse_test||{};const rows=Object.entries(R);
 return `${head(`How BFS ${E(SP[sport].n)} fantasy works`,'')}
 <div class="panel"><h3>The projection</h3><p>BFS projects each player's fantasy points per game from his season so far, his last 15 days and last season, weighted by how much each one has predicted the rest of a season in past years. Early in a season last year matters more; by midseason this year's numbers carry most of the weight. Points use ESPN's default ${E(SP[sport].n)} scoring.</p>
 ${rows.length?`<p>Tested on ${(F.model.players_tested||0).toLocaleString()} player-seasons the model never saw (average miss per game, lower is better):</p><div class="btw"><table class="bxt"><thead><tr><th>Method</th><th>Average miss (fantasy points a game)</th></tr></thead><tbody>${rows.sort((a,b)=>a[1]-b[1]).map(([k,v])=>`<tr class="${k==='BFS'?'bxme':''}"><td>${E(k==='BFS'?'BFS projection':'Use '+k)}</td><td>${(+v).toFixed(3)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="bmut">The model\'s test results appear here once the season starts.</p>'}</div>
 <div class="panel"><h3>The tools</h3><ul><li><b>Rankings:</b> points a game, season, last 15 days and ESPN's projection side by side; category leagues get z-scores (how far above an average rostered player in each stat).</li>
 <li><b>Start / Sit:</b> points a game × games in the next 7 days, with each opponent's BFS defense rating.</li><li><b>Waivers:</b> who is under-owned, hot, schedule-friendly this week, or a category specialist.</li>
 <li><b>Trades:</b> rest-of-season value (points a game × games left) and the category trade-off.</li><li><b>Draft:</b> BFS's board against ESPN's ADP, and a mock draft against AI drafters.</li><li><b>My League:</b> load your ESPN league, Sleeper (NBA) or paste a Yahoo roster.</li></ul></div>`};

// ---------------------------------------------------------------- Leaders & Awards (data/leaders.json: ESPN's leaders, BFS's award races)
B.render.leaders=async sport=>{const L=await B.data('leaders');
 const X=L&&L.sports&&L.sports[sport];if(!X||!(X.cats||[]).length&&!(X.awards||[]).length)return `<div class="panel">Leaders for the ${E(SP[sport].n)} are not available right now.</div>`;
 let NF=null;if(sport==='nfl'&&typeof PI!=='undefined'){NF={};Object.values(PI).forEach(p=>{if(p&&p.eid)NF[String(p.eid)]=p.id})}
 // leaders and award races open the player profile; NFL award rows carry the NFL id, so their ESPN id comes from eid
 const link=(id,n,eid)=>{const e=eid||(sport==='nfl'&&typeof PI!=='undefined'&&PI[id]&&PI[id].eid)||(/^\d+$/.test(String(id||''))?id:null);return e?`<a href="#p/${sport}/${E(e)}">${E(n)}</a>`:E(n)};
 const tlink=(tid,tm)=>tid?`<a class="bmut" href="#team/${sport}/${E(tid)}">${E(tm||'')}</a>`:`<span class="bmut">${E(tm||'')}</span>`;
 const ph=r=>r.img||(r.id&&/^\d+$/.test(String(r.id))?`https://a.espncdn.com/i/headshots/${SP[sport].hs||'nba'}/players/full/${r.id}.png`:sport==='nfl'&&typeof PI!=='undefined'&&PI[r.id]&&PI[r.id].eid?`https://a.espncdn.com/i/headshots/nfl/players/full/${PI[r.id].eid}.png`:'');
 const TROPHY='<svg class="ltro" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6M10 17h4"/></svg>';
 const won=(w,sport_)=>`<div class="lwonb">${TROPHY}<span>Won by <b>${E(w.w)}</b>${w.tm?` (${E(w.tm)})`:''}${w.note?` · ${E(w.note)}`:''}</span></div>`;
 // how the top three's chances moved this season (schedule played left to right)
 const trend=a=>{const T=a.rows.filter(r=>(r.h||[]).length>2).slice(0,3);if(T.length<2)return '';const x0=T[0].h[0][0],x1=T[0].h[T[0].h.length-1][0],mx=Math.max(.1,...T.flatMap(r=>r.h.map(p=>p[1]))),W=300,H=84,X=v=>6+(v-x0)/(x1-x0||1)*(W-12),Y=v=>H-8-v/mx*(H-20);
  return `<details class="bexp ltr"><summary>How the race has moved</summary><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Win chances of the top three through the season">${T.map((r,i)=>`<polyline class="lt${i}" points="${r.h.map(p=>X(p[0]).toFixed(1)+','+Y(p[1]).toFixed(1)).join(' ')}"/>${r.h.map(p=>`<circle class="lt${i}" cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="2.6"><title>${E(r.n)}: ${Math.round(p[1]*100)}% with ${Math.round(p[0]*100)}% of the season played</title></circle>`).join('')}`).join('')}</svg>
   <p class="bmut">${T.map((r,i)=>`<span class="ltk lt${i}"></span>${E(r.n)} ${Math.round(r.h[0][1]*100)}% → ${Math.round(r.h[r.h.length-1][1]*100)}%`).join(' · ')}</p><p class="bmut">How to read this chart: each line is one player's chance of winning, worked out with only the games played by then. Left is ${Math.round(x0*100)}% of the way through the season, right is now.</p></details>`};
 const ladder=a=>{const n=st['lw_'+a.k]?a.rows.length:Math.min(5,a.rows.length);return `<section class="panel lawd"><div class="bsech"><h3>${E(a.n)}</h3><span class="lchip${a.final?' lfinal':''}">${a.final?'Final':'Updates daily'}${a.season?' · '+E(a.season):''}</span></div>
  ${a.won?won(a.won):''}${a.acc?`<p class="bmut lacc">${E(a.acc)}</p>`:''}
  <ol class="lawl">${a.rows.slice(0,n).map((r,i)=>`<li class="${i===0?'lead':''}"><i>${i+1}</i>${face(ph(r),r.n)}<span><b>${link(r.id,r.n,r.eid)}</b><small>${tlink(r.tid,r.tm)}${r.line?' · '+E(r.line):''}</small>${r.p!=null?`<span class="lbar" aria-hidden="true"><i style="width:${Math.max(1,r.p*100).toFixed(1)}%"></i></span>`:''}${r.place?`<small class="lwhy">The No. ${r.place} ${E(r.grp)} season since ${r.since}</small>`:''}${i<3&&(r.why||[]).length?`<small class="lwhy">Strongest on ${r.why.map(E).join(', ')}</small>`:''}</span><em title="${E(a.score||'')}">${E(r.dv||'')}</em></li>`).join('')}</ol>
  ${trend(a)}
  ${a.rows.length>n?`<button class="ghost lmore" type="button" onclick="BFS.st['lw_${E(a.k)}']=1;BFS.refresh()">Show top ${a.rows.length}</button>`:''}
  ${a.note?`<p class="bmut">${E(a.note)}</p>`:''}${a.how?`<details class="bexp"><summary>How this race works</summary><p>${E(a.how)}</p></details>`:''}</section>`};
 const winners=a=>{const src=[...new Set(a.winners.flatMap(w=>[].concat(w.src||[])))];return `<section class="panel lawd lwinc"><div class="bsech"><h3>${E(a.n)}</h3><span class="lchip lfinal">Final</span></div>
  <ul class="lwin">${a.winners.map(w=>`<li>${TROPHY}<span><small>${E(w.n)}</small><b>${link(w.id,w.w)}</b><em>${tlink(w.tid,w.tm)}${w.line?' · '+E(w.line):''}</em>${(w.also||[]).length?`<em>Other finalists: ${w.also.map(E).join(', ')}</em>`:''}${w.note?`<em>${E(w.note)}</em>`:''}</span></li>`).join('')}</ul>
  ${a.how?`<p class="bmut">${E(a.how)}</p>`:''}${src.length?`<p class="bmut lsrc">Sources: ${src.map(E).join(', ')}</p>`:''}</section>`};
 const AW=X.awards||[],boot=AW.some(a=>a.k==='boot');
 const aw=AW.map(a=>a.winners?winners(a):ladder(a)).join('');
 const cats=(X.cats||[]).filter(c=>!(boot&&/goal/i.test(c.n||''))).map(c=>`<div class="panel lcat"><h3>${E(c.n)}</h3><ol>${c.rows.slice(0,st['lx_'+c.k]?10:5).map((r,i)=>`<li><i>${i+1}</i><span>${link(r.id,r.n)} ${tlink(r.tid,r.tm)}</span><b>${E(r.dv&&String(r.dv).length<=9?r.dv:f1(r.v,r.v%1?3:0))}</b></li>`).join('')}</ol>${c.rows.length>5&&!st['lx_'+c.k]?`<button class="ghost lmore" type="button" onclick="BFS.st['lx_${E(c.k)}']=1;BFS.refresh()">Top 10</button>`:''}</div>`).join('');
 const soc=B.isSoc(sport);
 return `${head(`${E(SP[sport].n)} ${soc?'Golden Boot & leaders':'Leaders & Awards'}`,`${E(X.season||'')} · stats from ESPN${AW.length?', award races by BFS':''}`)}
  ${aw?`<h3 class="lsec">${soc?'Golden Boot':'Award races'}</h3><div class="lawg">${aw}</div>`:''}${cats?`<h3 class="lsec">${soc?'More leaders':'Stat leaders'}</h3><div class="lgrid">${cats}</div>`:''}`};
})();

/* BFS soccer pages: Power & Odds (BFS Power, the season projection: title, Champions League places, relegation; MLS:
   Supporters' Shield and playoffs), the league table, team pages and match pages (goals, cards, lineups, team stats,
   BFS's win/draw/loss chances and the betting market's for comparison). Data: data/<league>.json from sports/soccer.py
   and ESPN's public API in the browser. */
(()=>{
const B=BFS,SP=B.SP,E=BFSC.esc,$=id=>document.getElementById(id);
const sg=BFSC.sgn,pc=p=>p==null?'–':p>0&&p<.005?'<1%':p<1&&p>.995?'>99%':Math.round(p*100)+'%';
const f2=(v,d=2)=>v==null?'–':BFSC.fmt(v,d);
const ord=n=>n+(n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'})[n%10]||'th');
const ago=iso=>{const m=(Date.now()-new Date(iso))/6e4;return m<60?Math.max(1,Math.round(m))+' min ago':m<1440?Math.round(m/60)+' h ago':(d=>d+(d===1?' day ago':' days ago'))(Math.round(m/1440))};
const head=(t,sub)=>`<div class="bday"><h2>${t}</h2>${sub?`<span class="bmut">${sub}</span>`:''}</div>`;
const tName=(D,id,long)=>{const t=(D&&D.teams||{})[id]||{};return (long?t.n:t.s)||t.n||t.ab||id};
const tLogo=(D,id)=>{const t=(D&&D.teams||{})[id]||{};return B.logo(t.logo,t.ab)};
const d0=t=>new Date(t*864e5+Date.UTC(2000,0,1)).toLocaleDateString(undefined,{month:'short',day:'numeric'});
const form=s=>`<span class="sform">${[...String(s||'')].map(c=>`<i class="f${c}" title="${c==='W'?'Win':c==='D'?'Draw':'Loss'}">${c}</i>`).join('')}</span>`;
const isEU=D=>!(D.model&&D.model.mls);

// ---------------------------------------------------------------- the formula and how it tested
function socFormula(sport,D){
 const M=D.model||{},w=M.w||{},rp=M.rp||{},el=M.elo||{},T=M.test||{},X=T.methods||{},fin=X['BFS Power (rating + Elo)'],elo=X.Elo,base=X['Base rates'],rat=X['BFS rating'];
 const row=(k,m,me)=>m?`<tr class="${me?'bxme':''}"><td>${E(k)}</td><td>${(m.picked*100).toFixed(1)}%</td><td>${m.rps.toFixed(4)}</td><td>${m.logloss.toFixed(4)}</td><td class="hm">${(m.draws_pred*100).toFixed(1)}% / ${(m.draws_real*100).toFixed(1)}%</td></tr>`:'';
 const a=D.acc&&D.acc.all;
 return `<details class="panel bexp"><summary><b>How BFS ${E(SP[sport].s||SP[sport].n)} Power and the odds work, and how accurate they are</b></summary>
 <p><b>BFS Power</b> is how many goals better than an average ${E(SP[sport].n)} team a team is on a neutral field. It combines:</p>
 <ol><li><b>The BFS rating</b>: a regression of every match's goal margin on the two teams plus a home edge. Every goal counts (no blowout cap helped in testing); a match ${Math.round(rp.half||600)} days old counts half as much as today's, and last season counts ${Math.round((rp.carry||0)*100)}% as much as this one, because in soccer a team's level moves slowly.</li>
 <li><b>An Elo rating</b> (K = ${E(el.K)}): every result moves both teams by how surprising it was; a draw counts as half a win, bigger wins move it more, promoted teams start below average, and each season starts ${Math.round((el.revert||0)*100)}% of the way back to average.</li></ol>
 <p><b>Win, draw and loss chances</b> come from an ordered logistic model: z = ${f2(w.a,4)} × (rating gap + home edge) + ${f2(w.b,4)} × (Elo gap + Elo home edge) ÷ 25. The home team wins with chance 1 / (1 + e<sup>${f2(M.c,4)} − z</sup>), the away team with 1 / (1 + e<sup>${f2(M.c,4)} + z</sup>), and the rest is the draw. Power = (${f2(w.a,4)} × rating + ${f2(w.b,4)} × Elo ÷ 25) ÷ ${f2(M.s,4)}, so a team ${f2(M.hfa,2)} goals better at home is the home edge.</p>
 <p><b>The season projection</b> plays the rest of the season 10,000 times with those chances, making every side a little better or worse than its rating in each run (no rating is exactly right). Teams level on points are split by goal difference (today's plus what Power expects from the remaining games), an approximation of each league's tie-breakers.</p>
 ${fin?`<p>Tested on ${(fin.games||0).toLocaleString()} Premier League, La Liga, Bundesliga, Serie A and Ligue 1 matches from ${T.test[0]-1}-${String(T.test[0]).slice(2)} to ${T.test[1]-1}-${String(T.test[1]).slice(2)}, every match predicted from earlier matches only, with settings chosen on ${T.train[0]-1}–${T.train[1]} only. RPS (ranked probability score) is the usual soccer measure: lower is better, and it rewards putting chance near the real result (a draw is closer to a home win than an away win is).</p>
 <div class="btw"><table class="bxt"><thead><tr><th>Method</th><th>Most likely result happened</th><th>RPS</th><th>Log loss</th><th class="hm">Draws predicted / real</th></tr></thead><tbody>${row('Same chances for every match (home, draw, away rates)',base)}${row('Elo alone',elo)}${row('BFS rating alone',rat)}${row('BFS Power (used)',fin,1)}</tbody></table></div>`:''}
 ${M.mls?`<p class="bmut"><b>MLS:</b> openfootball has no MLS history, so the MLS model uses the settings tested on the European leagues and ESPN's results since ${E(2023)}. ${M.trust&&M.trust<1?`MLS teams turned out to be closer together than those settings say, so the gap between two teams counts for ${Math.round(100*M.trust)}% of what it would in Europe (the home edge counts in full). Checked on both halves of the 2026 season, each with a setting fitted on the other half.`:''} Its own record this season is below.</p>`:''}
 ${a&&a.n?`<p>This season: the most likely result happened in <b>${a.right} of ${a.n}</b> matches (${a.pct}%), RPS ${a.rps}, log loss ${a.ll}. ${D.acc.d30&&D.acc.d30.n?`Last 30 days: ${D.acc.d30.right} of ${D.acc.d30.n}.`:''}${D.acc.strong&&D.acc.strong.n?` Strong Picks: <b>${D.acc.strong.right} of ${D.acc.strong.n}</b> (${D.acc.strong.pct}%).`:''}</p>`:''}
 ${M.lines?socLines(M):''}
 ${srcLine(D)}</details>`}
function socLines(M){const L=M.lines,O=M.strong,p=(a,b)=>(100*a/b).toFixed(1)+'%',t=L.test,cell=x=>x&&x[3]?`${p(x[2],x[3])} <small class="bmut">of ${x[3]}</small>`:'–';
 return `<p><b>When a match has a betting line</b>, BFS starts from it: the line's fair chances (margin removed) and the Elo gap go through the same kind of model. Tested on ${t.bfs.games.toLocaleString()} matches from ${E(L.seasons[0])} to ${E(L.seasons[1])}, each season predicted from earlier ones only: ${(100*t.none.picked).toFixed(1)}% right without the line, ${(100*t.bfs.picked).toFixed(1)}% with it, and an RPS of ${t.none.rps.toFixed(4)} against ${t.bfs.rps.toFixed(4)}.</p>
 <p><b>Strong Picks:</b> a match has three results, so even the best forecasts name the right one only a little over half the time. BFS marks the ones it can be sure of: a badge goes on a match where one result is ${Math.round(L.at*100)}% or likelier (${Math.round(O.at*100)}% without a line). In those tests they were right <b>${L.right.toLocaleString()} of ${L.n.toLocaleString()}</b> times (${p(L.right,L.n)}) with a line and ${p(O.right,O.n)} without.</p>
 <div class="btw"><table class="bxt"><thead><tr><th>Season</th><th>All matches</th><th>Strong Picks</th><th class="hm">Without lines</th></tr></thead><tbody>${Object.entries(L.by_season).reverse().map(([y,x])=>`<tr><td>${E(y)}</td><td>${p(x[0],x[1])} <small class="bmut">of ${x[1].toLocaleString()}</small></td><td>${cell(x)}</td><td class="hm">${cell(O.by_season[y])}</td></tr>`).join('')}</tbody></table></div>`}
function srcLine(D){const s=D.src||{};const p=[];
 if(s.openfootball_matches)p.push(`${(s.openfootball_matches||0).toLocaleString()} past matches from openfootball`);
 if(s.espn_matches)p.push(`${(s.espn_matches||0).toLocaleString()} from ESPN`);
 let ck='';if(s.scores_checked)ck=` Scores in both sources: <b>${s.scores_agree} of ${s.scores_checked} agree</b>${s.scores_checked>s.scores_agree?' (ESPN\'s is used where they differ)':''}.`;
 if(s.table_checked)ck+=` Points checked against ESPN's table: ${s.table_agree} of ${s.table_checked} teams match${s.table_checked>s.table_agree?' (a difference is usually a points deduction, which the table includes)':''}.`;
 return `<p class="bmut">Data: ${p.join(', ')||'ESPN'}.${ck}</p>`}

// ---------------------------------------------------------------- Power & Odds
async function power(sport){
 const D=await B.data(sport);if(!D)return `<div class="panel">BFS ${E(SP[sport].n)} ratings are not available right now.</div>`;
 const eu=isEU(D),R=D.rules||{},n=D.order.length;
 const cols=eu?[['p1','Title'],['ptop',`Top ${R.top}`],['prel','Relegated']]:[['p1',"Shield"],['ppo','Playoffs']];
 const rows=D.order.map(t=>{const m=D.teams[t],ch=m.rk7?m.rk7-m.rk:0;
  return `<tr><td class="bxr">${m.rk}<i class="bch ${ch>0?'bxup':ch<0?'bxdn':''}">${ch>0?'▲'+ch:ch<0?'▼'+(-ch):''}</i></td><td class="btm"><a href="#team/${sport}/${E(t)}">${tLogo(D,t)}<span><b class="hm2">${E(m.n)}</b><b class="sm2">${E(m.s||m.n)}</b>${m.conf&&!eu?`<small>${E(m.conf)}</small>`:''}</span></a></td>
  <td class="bpw">${sg(m.P,2)}</td><td>${m.pts}</td><td class="hm">${E(m.rec)}</td><td class="hm">${sg(m.gd,0)}</td><td>${m.xpts!=null?Math.round(m.xpts):'–'}</td>${cols.map(([k])=>`<td class="${k==='prel'?'bzr':''}">${m[k]!=null?pc(m[k]):'–'}</td>`).join('')}<td class="hm">${form(m.form)}</td></tr>`}).join('');
 return `${D.state==='off'?`<div class="bxnote">The ${E(SP[sport].n)} season is over: these are the final ${E(D.slabel)} numbers.</div>`:''}${head(`BFS ${E(SP[sport].s||SP[sport].n)} Power &amp; Odds <small class="bmut">${E(D.slabel)}</small>`,`Updated ${E(ago(D.at))}`)}
 ${socFormula(sport,D)}
 <div class="btw"><table class="bxt bpow bsoc"><thead><tr><th title="Rank by Power, and the change from a week ago">Rk</th><th>Team</th><th title="Goals better than an average team on a neutral field">Power</th><th>Pts</th><th class="hm">W-D-L</th><th class="hm">GD</th><th title="Projected final points">Proj</th>${cols.map(([k,l])=>`<th title="Chance from 10,000 simulations of the rest of the season">${E(l)}</th>`).join('')}<th class="hm">Form</th></tr></thead><tbody>${rows}</tbody></table></div>
 <p class="bmut bfoot">Power: goals better than an average ${E(SP[sport].n)} team on a neutral field. Proj: average final points in 10,000 simulations of the remaining ${(D.rest||[]).length} matches.${eu?` Top ${R.top}: the Champions League places (UEFA can add one more for the strongest leagues). Relegated: the bottom ${R.rel}${R.po?` (the ${ord(n-R.rel)}-placed team goes to a play-off)`:''}.`:' Playoffs: top 9 in each conference.'}</p>`}

// ---------------------------------------------------------------- League table (ESPN, live in the browser)
async function standings(sport){
 const [r,D]=await Promise.all([fetch(`https://site.api.espn.com/apis/v2/sports/${SP[sport].e}/standings`).then(x=>x.json()).catch(()=>null),SP[sport].team?B.data(sport):null]);
 if(!r)return `<div class="panel">ESPN's table did not load. <button class="ghost" onclick="BFS.refresh()">Try again</button></div>`;
 const groups=[];(function walk(n){if(n.standings&&n.standings.entries&&n.standings.entries.length)groups.push({n:n.name,e:n.standings.entries});(n.children||[]).forEach(walk)})(r);
 const v=(en,k)=>{const s=(en.stats||[]).find(x=>x.name===k||x.type===k);return s?(s.displayValue!=null&&s.displayValue!==''?s.displayValue:s.value):''};
 const R=(D&&D.rules)||{};
 const zone=(pos,len)=>{if(!D||!isEU(D)||groups.length>1)return '';if(pos<=R.top)return 'zt';if(pos>len-R.rel)return 'zr';if(R.po&&pos===len-R.rel)return 'zp';return ''};
 return `${head(`${E(SP[sport].n)} table`,'From ESPN'+(D?' · BFS Power rank and projected points for comparison':''))}<div class="${groups.length>1?'bgrid2':''}">${groups.map(gp=>`<div class="panel bstd"><h3>${E(gp.n)}</h3><div class="btw"><table class="bxt bsoct"><thead><tr><th>#</th><th>Team</th><th>GP</th><th class="hm">W</th><th class="hm">D</th><th class="hm">L</th><th class="hm">GF</th><th class="hm">GA</th><th>GD</th><th>Pts</th>${D?'<th title="BFS Power rank">BFS</th><th class="hm" title="Projected final points">Proj</th>':''}</tr></thead><tbody>${gp.e.slice().sort((a,b)=>(+v(a,'rank')||99)-(+v(b,'rank')||99)).map((en,i,arr)=>{const t=en.team||{},id=String(t.id),m=D&&D.teams[id],pos=+v(en,'rank')||i+1;
  return `<tr class="${zone(pos,arr.length)}"><td>${pos}</td><td class="btm"><a href="${m?`#team/${sport}/${E(id)}`:`#s/${sport}/scores`}">${B.logo((t.logos||[{}])[0].href||t.logo,t.abbreviation)}<span>${E(t.shortDisplayName||t.displayName)}</span></a></td><td>${E(v(en,'gamesPlayed'))}</td><td class="hm">${E(v(en,'wins'))}</td><td class="hm">${E(v(en,'ties'))}</td><td class="hm">${E(v(en,'losses'))}</td><td class="hm">${E(v(en,'pointsFor'))}</td><td class="hm">${E(v(en,'pointsAgainst'))}</td><td>${E(v(en,'pointDifferential'))}</td><td><b>${E(v(en,'points'))}</b></td>${D?`<td>${m?m.rk:''}</td><td class="hm">${m&&m.xpts!=null?Math.round(m.xpts):''}</td>`:''}</tr>`}).join('')}</tbody></table></div></div>`).join('')}</div>
 ${D&&isEU(D)&&groups.length===1?`<p class="bmut bfoot"><i class="zkey zt"></i> Champions League places <i class="zkey zr"></i> Relegation${R.po?' <i class="zkey zp"></i> Relegation play-off':''}</p>`:''}`}

// ---------------------------------------------------------------- Team page
async function showTeam(sport,id){
 B.ov('<div class="bload">Loading…</div>','team');const [D,S]=await Promise.all([B.data(sport),B.data('stories')]);const m=D&&D.teams[id];if(!m){B.ov('<div class="panel">Team not found.</div>','team');return}
 const eu=isEU(D),R=D.rules||{};
 const G=D.games.filter(g=>g[2]===id||g[3]===id).map(g=>{const home=g[2]===id;return {id:g[0],t:g[1],opp:home?g[3]:g[2],home,ms:home?g[4]:g[5],ts:home?g[5]:g[4],pw:home?g[6]:g[8],pd:g[7],pl:home?g[8]:g[6],post:g[9]}});
 const N=(D.next||[]).filter(g=>g.h===id||g.a===id);
 const hit=g=>{const r=g.ms>g.ts?0:g.ms===g.ts?1:2,ps=[g.pw,g.pd,g.pl];return ps[r]===Math.max(...ps)};
 const right=G.filter(g=>g.pw!=null&&hit(g)).length;
 const chart=BFSC.draw({type:'line',title:`BFS Power through the ${D.slabel} season`,y:'goals vs average',series:[{name:m.s||m.ab,color:m.c,pts:m.hist}]});
 const sts=(S&&S.stories||[]).filter(s=>s.sport===sport&&(s.team===id||(s.teams||[]).includes(id))).slice(0,4);
 const chances=eu?[['Win the league',m.p1],[`Top ${R.top}`,m.ptop],['Relegated',m.prel]]:[["Supporters' Shield",m.p1],['Make the playoffs',m.ppo]];
 B.ov(`<div class="tmh" style="--tc:${BFSC.vis(m.c,m.c2)}">${B.logo(m.logo,m.ab,'tlb')}<div><h2>${E(m.n)}</h2><div class="bmut">${E(SP[sport].n)}${m.pos?' · '+ord(m.pos):''} · ${m.pts} pts · ${E(m.rec)}</div></div><div class="tmp"><b>${sg(m.P,2)}</b><small>BFS Power · ${ord(m.rk)}</small></div></div>
 <div class="tmbtns"><button class="ghost" type="button" onclick="location.hash='vs/${sport}/${E(id)}/${E(D.order.find(t=>t!==id))}'">Compare with another team</button><button type="button" class="ghost" data-cal="${E(sport+'|'+id)}">Add games to my calendar</button></div>
 <div class="bstat">${[['Attack',sg(m.off,2)],['Defense',sg(m.def,2)],['Goal difference',sg(m.gd,0)],['Projected points',m.xpts!=null?Math.round(m.xpts):'–'],...chances.map(([k,p])=>[k,pc(p)])].map(x=>`<div><small>${x[0]}</small><b>${x[1]}</b></div>`).join('')}</div>
 <p class="bmut">Attack and defense: goals scored and allowed per match compared with an average ${E(SP[sport].n)} team, adjusted for opponents and home games (+ is better for both). The chances come from 10,000 simulations of the rest of the season. Form: ${form(m.form)}</p>
 ${chart}
 ${N.length?`<h3>Coming up</h3><div class="sglist">${N.map(g=>{const home=g.h===id,o=home?g.a:g.h;return `<a class="tmrow" href="#g/${sport}/${E(g.id)}"><span class="tmd">${d0(g.t)}</span><span class="btm2">${home?'vs':'at'} ${tLogo(D,o)} ${E(tName(D,o))}</span><span class="tmo">${B.odds3Bar({h:D.teams[g.h]||{},a:D.teams[g.a]||{}},{h:g.pH,d:g.pD,a:g.pA})}<small>Win ${pc(home?g.pH:g.pA)} · Draw ${pc(g.pD)} · Loss ${pc(home?g.pA:g.pH)}</small></span></a>`}).join('')}</div>`:''}
 <h3>Results <small class="bmut">BFS's most likely result happened in ${right} of ${G.length}</small></h3>
 <div class="sglist">${G.slice().reverse().map(g=>{const r=g.ms>g.ts?'W':g.ms<g.ts?'L':'D';return `<a class="tmrow" href="#g/${sport}/${E(g.id)}"><span class="tmd">${d0(g.t)}</span><span class="btm2">${g.home?'vs':'at'} ${tLogo(D,g.opp)} ${E(tName(D,g.opp))}</span><b class="tmr r${r}">${r} ${g.ms}-${g.ts}</b><span class="tmo"><small>BFS before: W ${pc(g.pw)} · D ${pc(g.pd)} · L ${pc(g.pl)}${g.pw!=null?(hit(g)?' ✓':' ✗'):''}</small></span></a>`}).join('')||'<p class="bmut">No matches yet this season.</p>'}</div>
 ${sts.length?`<h3>Stories</h3><div class="nlist">${sts.map(s=>BFS.storyRow(s)).join('')}</div>`:''}`,'team')}

// ---------------------------------------------------------------- Match page (ESPN summary)
const ML=x=>{x=+x;if(!x)return null;return x>0?100/(x+100):-x/(-x+100)};
let MT=0;
async function showGame(sport,id,again){
 if(!again)B.ov('<div class="bload">Loading the match…</div>','game');
 const later=()=>{clearTimeout(MT);MT=setTimeout(()=>{const o=$('bfsov');if(o&&!o.hidden&&location.hash===`#g/${sport}/${id}`)document.hidden?later():showGame(sport,id,1)},20000)};
 let d;try{const r=await fetch(`https://site.api.espn.com/apis/site/v2/sports/${SP[sport].e}/summary?event=${encodeURIComponent(id)}`);d=await r.json()}catch(e){if(again){later();return}B.ov(`<div class="panel">ESPN's match page did not load. <button class="ghost" onclick="BFS.showGame('${sport}','${E(id)}')">Try again</button></div>`,'game');return}
 const D=SP[sport].team?await B.data(sport):null;const h=d.header||{},c=(h.competitions||[])[0]||{},ty=(c.status||{}).type||{};
 const cs=(c.competitors||[]).slice().sort((x,y)=>x.homeAway==='home'?-1:1);
 const g={id,h:null,a:null,neutral:c.neutralSite,date:c.date};
 cs.forEach(x=>{const t=x.team||{};g[x.homeAway==='home'?'h':'a']={id:String(t.id),ab:t.abbreviation,n:t.displayName,logo:(t.logos||[{}])[0].href||t.logo,c:t.color,c2:t.alternateColor,score:x.score,shoot:x.shootoutScore,form:x.form}});
 const tl=t=>t&&D&&D.teams[t.id]?`#team/${sport}/${E(t.id)}`:'';
 let html=`<div class="gmh">${['h','a'].map(k=>{const t=g[k];if(!t)return '';const L=tl(t);return `<${L?`a href="${L}"`:'div'} class="gmt">${B.logo(t.logo,t.ab,'tlb')}<b>${E(t.n)}</b><small class="bmut">${t.form?'Form '+E(t.form):''}</small><span class="gms">${E(t.score??'')}${t.shoot!=null?` <small>(${E(t.shoot)})</small>`:''}</span></${L?'a':'div'}>`}).join('<div class="gmv">'+E(ty.shortDetail||'')+'</div>')}</div>`;
 const o=g.h&&g.a?B.bfsOdds3(sport,g,D):null;
 // the betting market's chances (vig removed) when ESPN lists odds
 const od=(d.odds||d.pickcenter||[]).find(x=>x&&x.homeTeamOdds&&x.awayTeamOdds&&x.drawOdds);let mk=null;
 if(od){const ph=ML(od.homeTeamOdds.moneyLine),pa=ML(od.awayTeamOdds.moneyLine),pd=ML(od.drawOdds.moneyLine!=null?od.drawOdds.moneyLine:od.drawOdds.moneyline);if(ph&&pa&&pd){const k=ph+pa+pd;mk={h:ph/k,d:pd/k,a:pa/k,src:(od.provider||{}).name||'the market'}}}
 const top=html;let S='',EV='',LU='',TS='';
 if(o)S+=`<div class="panel g3"><h3>${ty.state==='pre'?'Chances':'Chances before the match'}</h3>${[['BFS',o],mk?[`Market (${mk.src}, margin removed)`,mk]:null].filter(Boolean).map(([k,x])=>`<div class="g3r"><small>${E(k)}</small>${B.odds3Bar(g,x)}<div class="g3l"><span>${E(g.h.ab)} ${pc(x.h)}</span><span>Draw ${pc(x.d)}</span><span>${E(g.a.ab)} ${pc(x.a)}</span></div></div>`).join('')}${B.strongPick(sport,g,D)?`<p class="gstrong">${B.STRONG} BFS likes ${E((o.h>=o.a?g.h:g.a).n)}. On past seasons, picks this sure were right at least 75% of the time.</p>`:''}</div>`;
 // goals, cards and substitutions
 const K=(d.keyEvents||[]).filter(k=>k&&k.type);
 if(K.length){EV+=`<h3>Match events</h3><ol class="kev">${K.filter(k=>/goal|card|penalty|own goal|substitution|var/i.test(k.type.text||k.type.type||'')).map(k=>{const tx=k.type.text||'',home=k.team&&g.h&&String(k.team.id)===g.h.id,ic=/own goal/i.test(tx)?'⚽︎':/goal|penalty - scored/i.test(tx)?'⚽︎':/red/i.test(tx)?'🟥':/yellow/i.test(tx)?'🟨':/substitution/i.test(tx)?'⇄':'•';
  const who=(k.participants||[]).map(p=>p.athlete&&p.athlete.displayName).filter(Boolean);return `<li class="${home?'kh':'ka'}${k.scoringPlay?' kg':''}"><b>${E((k.clock||{}).displayValue||'')}</b><span>${ic}</span><span>${E(who.join(/substitution/i.test(tx)?' for ':', ')||k.shortText||tx)}${k.team?` <small class="bmut">${E(k.team.abbreviation||k.team.displayName||'')}</small>`:''}</span></li>`}).join('')}</ol>`}
 // team stats
 const T=(d.boxscore||{}).teams||[];
 if(T.length===2&&(T[0].statistics||[]).length){const want=['possessionPct','totalShots','shotsOnTarget','wonCorners','foulsCommitted','yellowCards','redCards','offsides','saves','accuratePasses','passPct','totalTackles','interceptions'];
  const st0=T.find(x=>x.homeAway==='home')||T[0],st1=T.find(x=>x.homeAway==='away')||T[1],get=(x,k)=>((x.statistics||[]).find(s=>s.name===k)||{});
  const rows=want.map(k=>{const a=get(st0,k),b=get(st1,k);if(a.displayValue==null&&b.displayValue==null)return '';const va=parseFloat(a.displayValue)||0,vb=parseFloat(b.displayValue)||0,pct=/Pct/.test(k);
   const fmt=(x,v)=>pct&&v<=1&&k!=='possessionPct'?Math.round(v*100)+'%':k==='possessionPct'?Math.round(v)+'%':E(x.displayValue);
   return `<div class="tsr"><span>${fmt(a,va)}</span><small>${E(a.label||b.label||k)}</small><span>${fmt(b,vb)}</span><div class="tsb"><i style="width:${va+vb?va/(va+vb)*100:50}%;background:${BFSC.vis(g.h.c,g.h.c2)}"></i><i style="width:${va+vb?vb/(va+vb)*100:50}%;background:${BFSC.vis(g.a.c,g.a.c2)}"></i></div></div>`}).join('');
  if(rows)TS=`<h3>Team stats</h3><div class="tstats"><div class="tsh"><b>${E(g.h.ab)}</b><b>${E(g.a.ab)}</b></div>${rows}</div>`}
 // lineups
 const RO=d.rosters||[];
 if(RO.length){const lu=RO.map(r=>{const t=r.team||{},L=(r.roster||[]);const pl=L.filter(x=>x.starter),sub=L.filter(x=>!x.starter&&x.subbedIn);
  const stv=(x,k)=>((x.stats||[]).find(s=>s.name===k)||{}).value;
  const li=x=>{const a=x.athlete||{},gl=stv(x,'totalGoals'),as=stv(x,'goalAssists'),yc=stv(x,'yellowCards'),rc=stv(x,'redCards');return `<li><i class="jn">${E(x.jersey||'')}</i>${a.id?`<a href="#p/${E(sport)}/${E(a.id)}">${E(a.displayName||'')}</a>`:E(a.displayName||'')}<small class="bmut"> ${E((x.position||{}).abbreviation||'')}</small>${gl?` <span title="goals">${'⚽︎'.repeat(Math.min(gl,4))}</span>`:''}${as?` <small title="assists">A${as>1?as:''}</small>`:''}${yc?' 🟨':''}${rc?' 🟥':''}${x.subbedOut?' <small class="bmut">off</small>':''}</li>`};
  const bench=L.filter(x=>!x.starter&&!x.subbedIn),LB=[['totalGoals','G'],['goalAssists','A'],['totalShots','SH'],['shotsOnTarget','SOT'],['foulsCommitted','FC'],['saves','SV']].filter(([k])=>L.some(x=>stv(x,k)));
  return {id:String(t.id),ab:t.abbreviation,n:t.displayName,logo:t.logo||(t.logos||[{}])[0].href,html:`<div class="panel"><h3>${r.formation?`Lined up ${E(r.formation)}`:'Lineup'}</h3><ol class="lu">${pl.map(li).join('')}</ol>${sub.length?`<h4 class="bmut">Came on</h4><ol class="lu">${sub.map(li).join('')}</ol>`:''}${bench.length?`<p class="bmut">On the bench: ${bench.map(x=>E((x.athlete||{}).displayName||'')).join(', ')}.</p>`:''}</div>${LB.length&&ty.state!=='pre'?`<h3>Player stats</h3><div class="btw bstick"><table class="bxt bbox" data-nosort><thead><tr><th>Player</th>${LB.map(([,l])=>`<th>${l}</th>`).join('')}</tr></thead><tbody>${pl.concat(sub).map(x=>`<tr><td class="bpl"><span>${(x.athlete||{}).id?`<a href="#p/${E(sport)}/${E(x.athlete.id)}">${E(x.athlete.displayName||'')}</a>`:E((x.athlete||{}).displayName||'')}</span></td>${LB.map(([k])=>`<td>${E(stv(x,k)??0)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:''}`}});
  LU=lu.length>1?B.sides('box'+id,sport,lu):lu[0].html}
 if(!K.length&&!RO.length&&ty.state==='pre')S+='<p class="bmut">Lineups and match events appear here around kickoff.</p>';
 const gi=d.gameInfo||{};if(gi.venue)S+=`<p class="bmut">${E(gi.venue.fullName||'')}${gi.attendance?` · attendance ${(+gi.attendance).toLocaleString()}`:''}</p>`;
 (again?B.ovAgain:B.ov)(top+B.gameTabs([['sum','Summary',S+EV],['box','Lineups & stats',LU],['team','Team stats',TS]])+'<p class="bmut bfoot">Live data: ESPN. BFS chances: BFS Power (see Power &amp; Odds).</p>','game');clearTimeout(MT);if(ty.state==='in')later()}

// ---------------------------------------------------------------- hook into the shared pages
const P0=B.render.power,S0=B.render.standings,T0=B.showTeam,G0=B.showGame;
B.render.power=(s,r)=>B.isSoc(s)?power(s):P0(s,r);
B.render.standings=(s,r)=>B.isSoc(s)?standings(s):S0(s,r);
B.showTeam=(s,id)=>B.isSoc(s)?showTeam(s,id):T0(s,id);
B.showGame=(s,id,a)=>B.isSoc(s)?showGame(s,id,a):G0(s,id,a);
})();

/* BFS News and Search. The home page is a news page for every sport (a live scores strip, BFS's own stories, the NFL's
   BFS Originals and headlines from around the leagues); each sport's News page is the same, for that sport. Search
   looks through everything on BFS: teams, players, fighters, champions, stories, articles
   and pages; Enter opens every result. */
(()=>{
const B=BFS,SP=B.SP,E=BFSC.esc,st=B.st,$=id=>document.getElementById(id);
const ago=iso=>{const m=(Date.now()-new Date(iso))/6e4;if(!(m>=0))return '';return m<60?Math.max(1,Math.round(m))+'m':m<1440?Math.round(m/60)+'h':Math.round(m/1440)+'d'};
const SPS=s=>(SP[s]||{}).s||(SP[s]||{}).n||String(s||'').toUpperCase();
const KIND=()=>B.KIND||{};
const hasNFL=()=>typeof ART!=='undefined'&&Array.isArray(ART);
const CHI={line:'<path d="M3 17l5-6 4 3 6-8 3 2"/>',bars:'<path d="M5 20V10M10 20V4M15 20v-7M20 20V8"/>',scatter:'<circle cx="6" cy="16" r="1.6"/><circle cx="10" cy="9" r="1.6"/><circle cx="15" cy="13" r="1.6"/><circle cx="18" cy="6" r="1.6"/>',
 dumbbell:'<path d="M5 8h10M8 16h11"/><circle cx="5" cy="8" r="2"/><circle cx="15" cy="8" r="2"/><circle cx="8" cy="16" r="2"/><circle cx="19" cy="16" r="2"/>',range:'<path d="M5 7h12M8 12h11M4 17h9"/>',calib:'<path d="M4 20L20 4"/><circle cx="8" cy="15" r="1.6"/><circle cx="15" cy="9" r="1.6"/>',
 cbar:'<path d="M12 3v18M12 7h7M12 12H6M12 17h5"/>',pctl:'<path d="M4 7h14M4 12h9M4 17h12"/>',odds:'<rect x="3" y="9" width="18" height="6" rx="2"/>',versus:'<path d="M12 4v16M5 8h6M13 8h4M7 13h4M13 13h7"/>',fight:'<path d="M12 4v16M6 8h6M12 13h6"/>',odds2:'<path d="M4 7h14M4 12h9M4 17h12"/>',table:'<path d="M4 5h16v14H4zM4 10h16M4 15h16M10 5v14"/>'};
function chIcon(s){const c=(s.blocks||[]).find(b=>b.chart);const t=s.ct?s.ct:c?c.chart.type:(s.blocks||[]).some(b=>b.table)?'table':null;return t?`<svg class="nchi" viewBox="0 0 24 24" aria-hidden="true">${CHI[t]||CHI.line}</svg>`:''}
function visual(s,D){const t=D&&D.teams&&D.teams[s.team||(s.teams||[])[0]];if(s.player)return `<span class="nvis pl"><img src="${E(s.player.hs)}" alt="" loading="lazy" onerror="this.remove()"></span>`;
 if(t)return `<span class="nvis" style="--tc:${BFSC.vis(t.c,t.c2)}">${t.logo?`<img src="${E(t.logo)}" alt="" loading="lazy" onerror="this.remove()">`:''}</span>`;
 return `<span class="nvis sp"><svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON[s.sport]||B.ICON.all}</svg></span>`}
// a BFS story in a list
function storyRow(s,D){return `<a class="nwrow" href="#story/${E(s.id)}">${visual(s,D)}<span class="nrb"><span class="nk2"><b>${E(SPS(s.sport))}</b> · ${E(KIND()[s.kind]||'Analysis')}</span><b class="nh">${E(s.title)}</b><span class="nd">${E(s.dek||'')}</span><small>${chIcon(s)}${E(ago(s.first||s.at))}${s.first&&s.at&&s.at!==s.first?' · updated':''}</small></span></a>`}
B.storyRow=s=>storyRow(s,B.st.D[s.sport]);
// when an NFL article belongs in the list: its last update, but a correction made days later doesn't bring an old story back to the top
const artT=a=>{const p=new Date(a.pub||a.upd||0),u=new Date(a.upd||a.pub||0);return u-p>1728e5?p:u};
function artRow(a){const img=typeof artImg==='function'?artImg(a):null;return `<a class="nwrow" href="#news/a/${E(a.id)}">${img?`<span class="nvis ph"><img src="${E(img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()"></span>`:`<span class="nvis sp"><svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON.nfl}</svg></span>`}<span class="nrb"><span class="nk2"><b>NFL</b> · BFS Original${a.kind?' · '+E(({breaking:'Breaking',preview:'Game preview',outlook:'Game outlook',slate:'Sunday outlook',recap:'Recap',injuries:'Injury report',landscape:'Fantasy landscape'})[a.kind]||''):''}</span><b class="nh">${E(a.title)}</b><span class="nd">${E(a.dek||'')}</span><small>${E(ago(a.upd||a.pub))}</small></span></a>`}
function hlRow(h){return `<a class="hrow" href="${E(h.u)}" target="_blank" rel="noopener">${h.img?`<img src="${E(h.img)}" alt="" loading="lazy" onerror="this.remove()">`:''}<span><small><b>${E(SPS(h.sport))}</b> · ESPN · ${E(ago(h.at))}</small><b>${E(h.t)}</b></span></a>`}
// the lead story: a floodlit panel, the story on one side and the sport's own ball, puck, glove or trophy on the other (web/bfs_ui.js turns it in real
// 3D where the device can; everywhere else it is a still picture). The chart is inside the story, with its explanation
const OBJ=s=>B.isSoc(s)?'soccer':{nfl:'football',ncaaf:'football',nba:'basketball',wnba:'basketball',ncaam:'basketball',nhl:'puck',mlb:'baseball',boxing:'glove',play:'trophy'}[s]||'trophy';
const HALL={football:'football',basketball:'hoops',puck:'hockey',baseball:'baseball',soccer:'soccer'};
B.hob=(ob,eager)=>`<div class="hob" data-ob="${ob}" aria-hidden="true"><img src="assets3d/ob/${ob}.webp" width="640" height="640" alt="" decoding="async"${eager?' fetchpriority="high"':' loading="lazy"'} onerror="this.closest('.hob').remove()"></div>`;
B.OBJ=OBJ;B.HALL=o=>`url(assets3d/ob/hall_${HALL[o]||'boxing'}.webp)`;
function lead(s,D){const t=D&&D.teams&&D.teams[s.team||(s.teams||[])[0]],p=s.p?s:(s.blocks||[]).find(b=>b.p),ob=OBJ(s.sport);
 return `<a class="nlead" href="#story/${E(s.id)}" style="--tc:${t?BFSC.vis(t.c,t.c2):'var(--sp)'};--hall:url(assets3d/ob/hall_${HALL[ob]||'boxing'}.webp)"><div class="nlt"><span class="nk2">${t&&t.logo?`<img src="${E(t.logo)}" alt="" width="30" height="30" onerror="this.style.display='none'">`:''}<b>${E(SPS(s.sport))}</b> · ${E(KIND()[s.kind]||'Analysis')} · ${E(ago(s.first||s.at))}</span><h2>${E(s.title)}</h2><p class="nd">${E(s.dek||'')}</p>${p?`<p class="nlp">${E(p.p.replace(/\*\*/g,'').slice(0,240))}${p.p.length>240?'…':''}</p>`:''}<span class="nread">Read the story →</span></div>${B.hob(ob,true)}</a>`}
function second(s,D){const t=D&&D.teams&&D.teams[s.team||(s.teams||[])[0]];return `<a class="nsec" href="#story/${E(s.id)}" style="--tc:${t?BFSC.vis(t.c,t.c2):'var(--acc)'}">${visual(s,D)}<span class="nk2"><b>${E(SPS(s.sport))}</b> · ${E(KIND()[s.kind]||'Analysis')}</span><b class="nh">${E(s.title)}</b><span class="nd">${E(s.dek||'')}</span><small>${chIcon(s)}${E(ago(s.first||s.at))}</small></a>`}

// ---------------------------------------------------------------- the scores strip
const STRIP={};
async function strip(sports){
 const day=B.etDay();const L=await Promise.all(sports.map(async s=>{let G=await B.scoreboard(s,day).catch(()=>[]);
  if(!G.length&&s!=='mma'){const t=await B.scoreboard(s,B.addDays(day,1)).catch(()=>[]);G=t.slice(0,8)}
  const D=s==='mma'?null:await B.data(s);if(SP[s].coll){const top=new Set((D&&D.order||[]).slice(0,25));G=G.filter(g=>g.h&&g.a&&(g.h.rank||g.a.rank||top.has(g.h.id)||top.has(g.a.id)))}
  return G.map(g=>({s,g,D}))}));
 const all=L.flat().sort((a,b)=>(a.g.state==='in'?0:a.g.state==='pre'?1:2)-(b.g.state==='in'?0:b.g.state==='pre'?1:2)||new Date(a.g.date)-new Date(b.g.date)).slice(0,40);
 if(!all.length)return '';
 if(all.some(x=>x.g.state==='in'))setTimeout(()=>{const req=st.req;setTimeout(async()=>{if(req!==st.req||document.hidden||document.body.dataset.tab!=='hub'||st.view!=='news')return;const el=$('nstrip');if(el){const h=await strip(sports);if(req===st.req&&$('nstrip'))$('nstrip').outerHTML=h}},30000)},0);
 return `<div class="nstrip" id="nstrip" aria-label="Scores"><div class="nstrc">${all.map(x=>B.chip(x.s,x.g,x.D)).join('')}</div><a class="nstrm" href="${sports.length>1?'#s/all/scores':sports[0]==='nfl'?'#live':sports[0]==='mma'?'#s/mma/events':`#s/${sports[0]}/scores`}">All scores →</a></div>`}

// ---------------------------------------------------------------- News (home = every sport)
const ALLS=B.TEAMS.concat(['ucl','mma','boxing']);
// your home page (per browser): which sports, which sections, which kinds of stories
const HP0={sports:null,scores:1,top:1,latest:1,heads:1,side:1,kinds:{perf:1,analysis:1,preview:1,power:1,fantasy:1}};
function spread(F){const out=[],rest=F.slice();while(rest.length){const l1=out[out.length-1],l2=out[out.length-2];let j=0;
 // two of a kind in a row is fine when they're different sports; three never, while another kind is close by
 if(l1){const W=Math.min(12,rest.length),bad=x=>x.k===l1.k&&(!l2||l2.k===l1.k||x.sp===l1.sp);for(j=0;j<W&&bad(rest[j]);j++);if(j>=W)j=0}
 out.push(rest.splice(j,1)[0])}return out}
const HK={perf:['perf'],preview:['preview','upset','recap'],power:['power','poll','season','chase','case'],fantasy:['player']};
const kindGroup=k=>Object.keys(HK).find(g=>HK[g].includes(k))||'analysis';
function homePrefs(){try{const v=JSON.parse(localStorage.getItem('bfs_home')||'null');return v?Object.assign({},HP0,v,{kinds:Object.assign({},HP0.kinds,v.kinds||{})}):HP0}catch(e){return HP0}}
B.homePrefs=homePrefs;
// the sports filter on the home page: one entry per sport bar item (soccer opens the last league used)
const NAVS=()=>B.ORDER.filter(k=>k!=='all').map(k=>k==='soccer'?[B.lastSoc(),'Soccer']:[k,SPS(k)]);
B.render.news=async(sport,req)=>{
 const HP=sport==='all'?homePrefs():HP0;
 const sports=sport==='all'?(HP.sports&&HP.sports.length?ALLS.filter(x=>HP.sports.includes(x)||(x==='ucl'&&HP.sports.includes('soccer'))||(B.isSoc(x)&&HP.sports.includes('soccer'))):ALLS):[sport];
 // the page needs only the headlines (stories_head.json, a tenth of the full stories), with the colors and badges of the teams in them. The full
  // stories are fetched when one is opened, the leagues' own files by the side panel once the page is up
  const all=()=>Promise.all(sports.map(s=>SP[s]&&SP[s].team?B.data(s):null));let S=await B.data('stories_head'),Ds;if(S&&S.teams)Ds=sports.map(s=>({teams:S.teams[s]||{}}));else [S,Ds]=await Promise.all([B.data('stories'),all()]);
 // the scores come from ESPN one league at a time: the page doesn't wait for them. The last strip (or an empty one the same height) holds the place
 const sk=sports.join(),strp=STRIP[sk]!=null?STRIP[sk]:'<div class="nstrip wait" id="nstrip" aria-hidden="true"></div>';
 const DM={};sports.forEach((s,i)=>DM[s]=Ds[i]);
 let L=(S&&S.stories||[]).filter(s=>sports.includes(s.sport)&&(sport!=='all'||HP.kinds[kindGroup(s.kind)]!==0));
 // what leads: the newest important story (fresh power rankings, upsets, previews and streaks ahead of evergreen pieces)
 const W={chase:2.4,case:2,close:1.4,poisson:1.3,regress:1.3,news:1.8,deep:1.7,upset:1.6,preview:1.5,power:1.4,season:1.4,perf:1.3,streak:1.3,skid:1.3,sim:1.3,market:1.3,recap:1.2,player:1.1,turn:1.1};
 const age=s=>(Date.now()-new Date(s.first||s.at))/36e5;
 L=L.slice().sort((a,b)=>new Date(b.first||b.at)-new Date(a.first||a.at));
 const pick=L.slice(0,30).sort((a,b)=>(W[b.kind]||1)/(1+age(b)/18)-(W[a.kind]||1)/(1+age(a)/18));
 // under it: two more, each a different kind of story (and sport, on the home page) from the lead and each other
 const ld=pick[0],sec=[];for(const s of pick){if(sec.length>=2)break;if(s===ld)continue;const seen=[ld,...sec].filter(Boolean);if(seen.some(x=>x.kind===s.kind)||(sport==='all'&&seen.some(x=>x.sport===s.sport)))continue;sec.push(s)}
 for(const s of pick){if(sec.length>=2)break;if(s!==ld&&!sec.includes(s))sec.push(s)}
 const used=new Set([ld,...sec].filter(Boolean).map(s=>s.id));
 let feed=L.filter(s=>!used.has(s.id)).map(s=>({t:new Date(s.first||s.at),k:s.kind,sp:s.sport,h:storyRow(s,DM[s.sport])}));
 if((sport==='all'&&HP.kinds.fantasy!==0&&sports.includes('nfl')||sport==='nfl')&&hasNFL())feed=feed.concat(ART.slice().sort((a,b)=>artT(b)-artT(a)).slice(0,sport==='nfl'?40:12).map(a=>({t:artT(a),k:'nfl:'+(a.kind||''),sp:'nfl',h:artRow(a)})));
 feed.sort((a,b)=>b.t-a.t);
 // mix it up: big-game stories, previews, rankings, season pieces and fantasy land in batches when the data updates, so walk the
 // newest-first list and, where the next story would be the same kind as the last one, pull forward the nearest one that isn't
 // (looking at most 12 ahead, so nothing moves far from where its time puts it)
 feed=spread(feed);
 const n0=st.nmore||30,shown=feed.slice(0,n0);
 const filt=sport==='all'?`<nav class="nwfilt" aria-label="Sports"><button type="button" class="nwcust" data-homecust>⚙ Customize</button>${NAVS().map(([s,n])=>`<a href="#s/${s}/news">${E(n)}</a>`).join('')}</nav>`:'';
 const side=`<aside class="nwside"><div class="panel nhl" id="nheads"><h3>Around ${sport==='all'?'the leagues':sport==='boxing'?'boxing':'the '+E(SPS(sport))}</h3><div class="bload">Loading headlines…</div></div><div id="nside2"></div></aside>`;
 const fav=await B.favStrip(sports).catch(()=>'');
 const top=HP.top?`${ld?lead(ld,DM[ld.sport]):''}${sec.length?`<div class="nsecs">${sec.map(s=>second(s,DM[s.sport])).join('')}</div>`:''}`:'';
 const latest=(HP.latest&&(shown.length||!top))||!HP.top?`<h3 class="nfh">Latest from BFS</h3><div class="nlist">${(HP.top?shown:L.slice(0,n0).map(s=>({h:storyRow(s,DM[s.sport])}))).map(x=>x.h).join('')||'<div class="panel">No stories yet. BFS writes them as games are played.</div>'}</div>${feed.length>n0?'<button class="ghost nwmore" type="button" onclick="BFS.st.nmore=(BFS.st.nmore||30)+30;BFS.refresh()">More stories</button>':''}`:'';
 const html=`${fav}${HP.scores?strp:''}${filt}<section class="panel ndesk" id="ndesk" aria-live="polite" hidden></section><div class="nwrap2${HP.heads||HP.side?'':' noside'}"><div class="nmain">${top}
  ${latest}</div>${HP.heads||HP.side?side:''}</div>`;
 // after the page is in: scores, headlines and the side panels (they load from ESPN and the data files)
 if(HP.scores)strip(sports.filter(s=>s!=='boxing')).catch(()=>'').then(h=>{STRIP[sk]=h;const el=$('nstrip');if(req!==st.req||!el||h===el.outerHTML)return;const x=(el.querySelector('.nstrc')||el).scrollLeft,x2=el.scrollLeft;el.outerHTML=h;const n=$('nstrip');if(n&&x2)n.scrollLeft=x2;else if(n&&x&&n.querySelector('.nstrc'))n.querySelector('.nstrc').scrollLeft=x});
 if(sport!=='boxing')setTimeout(()=>{if(req===st.req)B.desk(sports,req)},0);
 setTimeout(async()=>{if(req!==st.req)return;
  const H=(await Promise.all(sports.filter(s=>sport!=='all'||(s!=='ncaam'&&(!B.isSoc(s)||s==='epl'))).map(s=>B.headlines(s,sport==='all'?3:12).catch(()=>[])))).flat().sort((a,b)=>new Date(b.at)-new Date(a.at)).slice(0,sport==='all'?14:12);
  const el=$('nheads');if(el&&!HP.heads){el.remove();return}if(el&&req===st.req)el.innerHTML=`<h3>Around ${sport==='all'?'the leagues':sport==='boxing'?'boxing':'the '+E(SPS(sport))}</h3>${H.length?H.map(hlRow).join(''):'<p class="bmut">No headlines right now.</p>'}<small class="bmut nsrc">Headlines link to ESPN.</small>`},0);
 setTimeout(async()=>{const s2=$('nside2');if(!s2||req!==st.req||!HP.side)return;let h='';(await all()).forEach((d,i)=>DM[sports[i]]=d);if(req!==st.req)return;
  if(sport==='all'){h=`<div class="panel"><h3>No. 1 in BFS Power</h3>${B.TEAMS.map(s=>{const D=DM[s];if(!D||!D.order||!D.order.length)return '';const t=D.teams[D.order[0]];return `<a class="ntop" href="#s/${s}/power"><small>${E(SPS(s))}</small>${B.logo(t.logo,t.ab)}<b>${E(t.s||t.n)}</b><span>${E(t.rec)}</span></a>`}).join('')}</div>`}
  else if(DM[sport]&&DM[sport].order){const D=DM[sport];h=`<div class="panel"><h3>BFS Power top 10</h3><ol class="bmini">${D.order.slice(0,10).map(t=>{const m=D.teams[t];return `<li><a href="#team/${sport}/${E(t)}">${B.logo(m.logo,m.ab)}<span>${E(m.s||m.n)}</span><small>${E(m.rec)}</small><b>${BFSC.sgn(m.P)}</b></a></li>`}).join('')}</ol><a class="bmore" href="#s/${sport}/power">Full rankings →</a></div>`}
  else if(sport==='mma'){const M=await B.data('mma');const e=M&&(M.upcoming||[])[0];if(e)h=`<div class="panel"><h3>Next: ${E(e.name)}</h3>${e.bouts.slice(0,5).map(b=>`<div class="nfight"><span>${E((M.fighters[b.a]||{}).n||'?')}</span><b>${b.p!=null?Math.round(b.p*100)+'%':''}</b><span>${E((M.fighters[b.b]||{}).n||'?')}</span></div>`).join('')}<a class="bmore" href="#s/mma/events">BFS picks for every fight →</a></div>`}
  else if(sport==='boxing'){const X=await B.data('boxing');const U=((X&&X.men)||[]).filter(d=>d.status==='undisputed');if(U.length)h=`<div class="panel"><h3>Undisputed champions</h3>${U.map(d=>`<div class="nfight"><span>${E(d.div)}</span><b>${E(d.top||'')}</b></div>`).join('')}<a class="bmore" href="#s/boxing/champs">Every belt →</a></div>`}
  if(req===st.req&&$('nside2'))$('nside2').innerHTML=h;},0);
 return html};

// side panels fold: tap a panel's title to open or close it (remembered on this device); long lists show the first few
document.addEventListener('click',e=>{const h=e.target.closest('.nwside .panel>h3');if(!h)return;const p=h.parentElement;p.classList.toggle('shut');
 try{const k='bfs_fold',m=JSON.parse(localStorage.getItem(k)||'{}');m[h.textContent.trim().slice(0,40)]=p.classList.contains('shut')?1:0;localStorage.setItem(k,JSON.stringify(m))}catch(x){}});
let foldQ=0;const foldScan=()=>{foldQ=0;let m={};try{m=JSON.parse(localStorage.getItem('bfs_fold')||'{}')}catch(x){}
 document.querySelectorAll('.nwside .panel').forEach(p=>{const h=p.querySelector(':scope>h3');if(!h)return;
  if(!p.dataset.fold){p.dataset.fold=1;h.setAttribute('role','button');h.tabIndex=0;if(m[h.textContent.trim().slice(0,40)])p.classList.add('shut')}
  const rows=p.querySelectorAll(':scope>.ntop,:scope>.hrow');if(rows.length>6&&!p.querySelector(':scope>.bshowall')){p.classList.add('clip');const b=document.createElement('button');b.type='button';b.className='ghost bshowall';b.textContent=`Show all ${rows.length}`;
   b.onclick=()=>{p.classList.toggle('clip');b.textContent=p.classList.contains('clip')?`Show all ${rows.length}`:'Show fewer'};p.appendChild(b)}})};
new MutationObserver(()=>{if(!foldQ)foldQ=requestAnimationFrame(foldScan)}).observe(document.documentElement,{childList:true,subtree:true});
// ---------------------------------------------------------------- a fantasy player (NBA, NHL, MLB) from search
// ---------------------------------------------------------------- search
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
const PAGES=[['Favorites','#s/all/fav','favorites my teams following starred'],['Scores today','#s/all/scores','scores live games today results schedule'],['Power rankings','#s/all/power','power rankings best teams'],...(B.PRANKS||['nfl','nba','nhl','mlb','wnba','ncaaf','ncaam','epl']).map(s=>[`${SP[s].n} player rankings`,`#s/${s}/pr`,'best players by position rating how good']),...['nfl','nba','nhl','mlb','wnba','ncaaf','ncaam'].map(s=>[`${SP[s].n} award races`,`#s/${s}/leaders`,'awards mvp race opoy dpoy rookie of the year heisman cy young hart trophy chances leaders']),['Quizzes and Pick\'em','#s/play/games','quiz trivia higher or lower guess the player daily grid pick em picks games'],
 ...['nfl','nba','nhl','mlb','wnba'].flatMap(k=>[[`${SP[k].n} playoff odds`,`#s/${k}/odds`,`${k} playoff odds chances picture bracket simulator title championship super bowl stanley cup world series projected standings`],[`${SP[k].n} injury report`,`#s/${k}/inj`,`${k} injuries injury report who is out hurt status`]]),
 ['Compare two teams','#vs/nfl','compare teams side by side head to head matchup who wins'],
 ['NFL fantasy rankings','#players','fantasy football rankings start sit projections'],['NFL trade values','#players/values','trade values trade chart dynasty'],['My league','#league','my league lineup waivers matchup roster'],['Mock draft','#draft','mock draft draft board'],
 ['Fantasy help: trade analyzer','#help','trade analyzer waivers trends matchups betting props parlays'],['How BFS works','#learn','learn how it works accuracy sources'],['NFL standings','#s/nfl/standings','nfl standings'],['NBA standings','#s/nba/standings','nba standings'],['NHL standings','#s/nhl/standings','nhl standings'],['MLB standings','#s/mlb/standings','mlb standings'],
 ['NBA fantasy','#s/nba/fantasy','nba fantasy basketball rankings categories'],['NHL fantasy','#s/nhl/fantasy','nhl fantasy hockey rankings'],['MLB fantasy','#s/mlb/fantasy','mlb fantasy baseball rankings'],['UFC fights and picks','#s/mma/events','ufc mma fights picks card'],['UFC rankings','#s/mma/rankings','ufc rankings pound for pound p4p'],['Boxing champions','#s/boxing/champs','boxing champions belts undisputed'],
 ['College football top 25','#s/ncaaf/power','college football cfb top 25 rankings poll'],["Men's college basketball top 25",'#s/ncaam/power','college basketball cbb march madness top 25 rankings']];
let IDX=null,IDXAT=0;
async function index(){if(IDX&&Date.now()-IDXAT<6e5)return IDX;const out=[];
 const T=B.TEAMS;const [Ds,Fs,M,X,S]=await Promise.all([Promise.all(T.map(s=>B.data(s))),Promise.all(['nba','nhl','mlb'].map(s=>B.data(s+'_fantasy'))),B.data('mma'),B.data('boxing'),B.data('stories')]);
 T.forEach((s,i)=>{const D=Ds[i];if(!D)return;D.order.forEach(t=>{const m=D.teams[t];out.push({k:'team',s,id:t,n:m.n,x:[m.s,m.ab,m.conf].filter(Boolean).join(' '),sub:`${SPS(s)} · ${m.rec} · BFS No. ${m.rk}`,img:m.logo,h:`#team/${s}/${t}`,w:SP[s].coll?.9:1.2})})});
 ['nba','nhl','mlb'].forEach((s,i)=>{const F=Fs[i];if(!F)return;F.players.forEach(p=>out.push({k:'player',s,id:p.id,n:p.n,x:[p.tm,p.pos].filter(Boolean).join(' '),sub:`${SPS(s)} · ${p.tm||''} ${p.pos||''} · ${BFSC.fmt(p.fp,1)} ${F.mode==='in'?'FP/G':'proj'}`,img:`https://a.espncdn.com/i/headshots/${SP[s].hs}/players/full/${p.id}.png`,h:`#p/${s}/${p.id}`,w:1+(p.own||0)/200}))});
 if(typeof P!=='undefined'&&Array.isArray(P))P.forEach(p=>out.push(Object.assign({k:'player',s:'nfl',id:p.id,n:p.n,x:[p.t,p.p,typeof TNAME!=='undefined'?TNAME[p.t]:''].filter(Boolean).join(' '),sub:`NFL · ${p.t} ${p.p}`,w:1.1},p.eid?{h:`#p/nfl/${p.eid}`,img:`https://a.espncdn.com/i/headshots/nfl/players/full/${p.eid}.png`}:{nfl:1})));
 if(M)Object.entries(M.fighters||{}).forEach(([id,f])=>{if(f.n&&(f.active||f.last))out.push({k:'fighter',s:'mma',id,n:f.n,x:[f.wc,f.country].filter(Boolean).join(' '),sub:`UFC · ${f.rec||''} · ${f.wc||''}`,img:`https://a.espncdn.com/i/headshots/mma/players/full/${id}.png`,h:`#fighter/${id}`,w:.9})});
 if(X)['men','women'].forEach(w=>(X[w]||[]).forEach(d=>Object.entries(d.champs||{}).forEach(([b,L])=>(L||[]).forEach(c=>out.push({k:'boxer',s:'boxing',n:c.name,x:`${d.div} ${b} champion`,sub:`Boxing · ${d.div}${w==='women'?' (women)':''} · ${b}`,h:'#s/boxing/champs',w:.9})))));
 if(S)(S.stories||[]).forEach(s=>out.push({k:'story',s:s.sport,id:s.id,n:s.title,x:(s.dek||'')+' '+(s.blocks||[]).filter(b=>b.p&&!b.x).map(b=>b.p).join(' ').slice(0,600),sub:`${SPS(s.sport)} · ${(B.KIND||{})[s.kind]||'Story'} · ${ago(s.first||s.at)} ago`,h:`#story/${s.id}`,t:s.first||s.at,w:1}));
 if(hasNFL())ART.forEach(a=>out.push({k:'story',s:'nfl',id:a.id,n:a.title,x:a.dek||'',sub:`NFL · BFS Original · ${ago(a.upd||a.pub)} ago`,h:`#news/a/${a.id}`,t:a.upd||a.pub,w:1}));
 PAGES.forEach(([n,h,x])=>out.push({k:'page',n,x,sub:'Page',h,w:.8}));
 out.forEach(o=>{o.nn=norm(o.n);o.nx=norm(o.x)});IDX=out;IDXAT=Date.now();return out}
function score(o,q,toks){const n=o.nn;let sc=0;
 if(n===q)sc=100;else if(n.startsWith(q))sc=80;else if(n.split(' ').some(w=>w.startsWith(q)))sc=65;else if(n.includes(q))sc=50;
 else if(toks.every(t=>n.includes(t)||o.nx.includes(t)))sc=toks.every(t=>n.includes(t))?45:o.k==='story'?25:30;
 else return 0;
 if(o.k==='story'&&o.t)sc+=Math.max(0,8-(Date.now()-new Date(o.t))/864e5);return sc*(o.w||1)}
async function find(q,lim){const Q=norm(q);if(Q.length<2)return [];const toks=Q.split(' ').filter(t=>t.length>1);const I=await index();
 return I.map(o=>[score(o,Q,toks),o]).filter(x=>x[0]>0).sort((a,b)=>b[0]-a[0]).slice(0,lim||400).map(x=>x[1])}
const KL={team:'Teams',player:'Players',fighter:'UFC fighters',boxer:'Boxing champions',story:'Stories',page:'Pages'};
function resRow(o){const img=o.img?`<img src="${E(o.img)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`:o.nfl&&typeof PI!=='undefined'&&typeof avatar==='function'&&PI[o.id]?avatar(PI[o.id],34):`<span class="srk">${o.k==='story'?'¶':o.k==='page'?'→':'•'}</span>`;
 const a=o.nfl?`href="#" data-pl="${E(o.id)}"`:`href="${E(o.h)}"`;return `<a class="srow" ${a}>${img}<span><b>${E(o.n)}</b><small>${E(o.sub||'')}</small></span></a>`}
B.search.results=async q=>{q=String(q||'').trim();
 B.ov(`<div class="sform2"><form id="sform2" role="search"><input id="sq2" type="search" value="${E(q)}" placeholder="Search BFS" aria-label="Search BFS" autocomplete="off"><button class="btn" type="submit">Search</button></form></div><div id="sres"><div class="bload">Searching…</div></div>`,'search');
 const f=$('sform2');if(f)f.onsubmit=e=>{e.preventDefault();const v=$('sq2').value.trim();if(v)location.hash='search/'+encodeURIComponent(v)};
 if(!q){$('sres').innerHTML='<p class="bmut">Type a team, player, fighter or story.</p>';return}
 const all=await find(q);
 const groups={};all.forEach(o=>(groups[o.k]=groups[o.k]||[]).push(o));
 const order=['team','player','fighter','boxer','story','page'];
 const el=$('sres');if(!el)return;
 el.innerHTML=all.length?`<p class="bmut">${all.length} result${all.length>1?'s':''} for “${E(q)}”</p>`+order.filter(k=>groups[k]).map(k=>`<section class="sgrp"><h3>${KL[k]} <small class="bmut">${groups[k].length}</small></h3><div class="slist">${groups[k].slice(0,k==='story'?30:k==='player'?40:20).map(resRow).join('')}</div></section>`).join('')
  :`<div class="panel">Nothing on BFS matches “${E(q)}”. Try a team or player name, or a sport.</div>`};
// typing: suggestions under the box; Enter: every result
let acT=null;
async function suggest(inp,box){const q=inp.value.trim();if(q.length<2){box.hidden=true;return}const R=(await find(q,8));if(inp.value.trim()!==q)return;
 box.innerHTML=(R.length?R.map(resRow).join(''):'')+`<a class="srow sall" href="#search/${encodeURIComponent(q)}"><span class="srk">↵</span><span><b>See everything for “${E(q)}”</b><small>Teams, players, stories, pages</small></span></a>`;box.hidden=false}
function wire(form,inp,box){if(!form||form.dataset.w)return;form.dataset.w='1';
 inp.addEventListener('input',()=>{clearTimeout(acT);acT=setTimeout(()=>suggest(inp,box),120)});
 inp.addEventListener('focus',()=>{index().catch(()=>{});if(inp.value.trim().length>1)suggest(inp,box)});
 inp.addEventListener('keydown',e=>{if(e.key==='Escape'){box.hidden=true;inp.blur()}});
 form.addEventListener('submit',e=>{e.preventDefault();const q=inp.value.trim();if(!q)return;box.hidden=true;inp.blur();document.body.classList.remove('sopen');location.hash='search/'+encodeURIComponent(q)});
 document.addEventListener('click',e=>{if(!form.contains(e.target))box.hidden=true;else if(e.target.closest('.srow'))setTimeout(()=>{box.hidden=true;document.body.classList.remove('sopen')},0)})}
B.search.open=()=>{const f=$('gsform'),i=$('gsq');if(!f)return;document.body.classList.add('sopen');wire(f,i,$('gsac'));setTimeout(()=>i.focus(),30)};
function init(){const f=$('gsform');if(f)wire(f,$('gsq'),$('gsac'));
 // the header's search button opens this search (it used to open the NFL player finder)
 document.addEventListener('click',e=>{const b=e.target.closest('#qsbtn');if(b){e.preventDefault();e.stopImmediatePropagation();if(document.body.classList.contains('sopen')){document.body.classList.remove('sopen')}else B.search.open()}
  if(e.target.closest('.sclose'))document.body.classList.remove('sopen')},true);
 // an NFL player picked from search opens his card; close the search first
 document.addEventListener('click',e=>{if(e.target.closest('#bfsov [data-pl], #gsac [data-pl]')){B.closeOv();document.body.classList.remove('sopen')}},true);
 addEventListener('keydown',e=>{if(e.key==='/'&&!/input|textarea|select/i.test((document.activeElement||{}).tagName||'')){e.preventDefault();B.search.open()}})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else setTimeout(init,0);
// fantasy player pages: #pl/<sport>/<id>
(()=>{const r0=B.route;B.route=h=>{const [k,a,b]=String(h||'').split('/');if(k==='pl'&&SP[a]&&b){if(document.body.dataset.tab!=='hub')B.openHub(a,'fantasy');try{history.replaceState(null,'','#'+h)}catch(e){}B.showPlayer(a,b);return true}return r0(h)}})();

// ---------------------------------------------------------------- favorites: star a team or a player; they lead the home page
// stored as {t:["nba:24",…],p:["nhl:3895074",…]} under bfs_fav, which follows a signed-in account to every device
const FV=()=>{try{const o=JSON.parse(localStorage.getItem('bfs_fav')||'{}');return {t:Array.isArray(o.t)?o.t:[],p:Array.isArray(o.p)?o.p:[]}}catch(e){return {t:[],p:[]}}};
const favHas=(k,key)=>FV()[k].includes(key);
function favSet(k,key,on){const o=FV();o[k]=o[k].filter(x=>x!==key);if(on)o[k].unshift(key);o[k]=o[k].slice(0,40);
 try{localStorage.setItem('bfs_fav',JSON.stringify(o))}catch(e){}if(window.__accDirty)window.__accDirty('bfs_fav')}
const STAR='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>';
function starBtn(k,key,what){const on=favHas(k,key);return `<button type="button" class="favbtn${on?' on':''}" data-bfav="${E(k+'|'+key)}" aria-pressed="${on}" title="${on?'Unfollow':'Follow'} ${E(what)}">${STAR}<span>${on?'Following':'Follow'}</span></button>`}
document.addEventListener('click',e=>{const b=e.target.closest('[data-bfav]');if(!b)return;const [k,key]=b.dataset.bfav.split('|'),on=!favHas(k,key);favSet(k,key,on);
 document.querySelectorAll(`[data-bfav="${CSS.escape(b.dataset.bfav)}"]`).forEach(x=>{x.classList.toggle('on',on);x.setAttribute('aria-pressed',on);const sp=x.querySelector('span');if(sp)sp.textContent=on?'Following':'Follow'});
 if(document.body.dataset.tab==='hub'&&['news','fav'].includes(B.st.view))B.refresh()});   // the page behind updates
const addStar=(k,key,what)=>{const h=document.querySelector('#bfsovc .tmh');if(h&&!h.querySelector('.favbtn'))h.insertAdjacentHTML('beforeend',starBtn(k,key,what))};
const T1=B.showTeam;B.showTeam=async(s,id)=>{await T1(s,id);const D=B.st.D[s],m=D&&D.teams&&D.teams[id];if(m)addStar('t',`${s}:${id}`,m.n||m.ab||'this team')};
B.fav={get:FV,has:favHas,set:favSet};B.starBtn=starBtn;
// the home page's "Following" strip and the Favorites page: each team's last result and next game, each player's BFS points
const favCards=async sports=>{const o=FV();const T=o.t.filter(x=>sports.includes(x.split(':')[0])),P=o.p.filter(x=>sports.includes(x.split(':')[0]));if(!T.length&&!P.length)return '';
 const Ds={};await Promise.all([...new Set(T.map(x=>x.split(':')[0]))].map(async s=>Ds[s]=await B.data(s)));
 const Fs={};await Promise.all([...new Set(P.map(x=>x.split(':')[0]))].map(async s=>Fs[s]=await B.data(s+'_fantasy')));
 const day=t=>new Date((t-0)*864e5+Date.UTC(2000,0,1)).toLocaleDateString(undefined,{month:'short',day:'numeric'});
 const cards=T.map(x=>{const [s,id]=x.split(':'),D=Ds[s],m=D&&D.teams&&D.teams[id];if(!m)return '';
  const G=(D.games||[]).filter(g=>(g[2]===id||g[3]===id)&&g[4]!=null&&g[5]!=null).sort((a,b)=>b[1]-a[1])[0];
  let last='';if(G){const home=G[2]===id,ms=home?G[4]:G[5],ts=home?G[5]:G[4],o=D.teams[home?G[3]:G[2]]||{};last=`<a href="#g/${s}/${E(G[0])}" class="${ms>ts?'bxw':ms<ts?'bxl':''}">${ms>ts?'W':ms<ts?'L':'D'} ${ms}-${ts} ${home?'vs':'@'} ${E(o.ab||'')}</a>`}
  const N=(D.next||[]).find(g=>g.h===id||g.a===id);let nx='';if(N){const home=N.h===id,o=D.teams[home?N.a:N.h]||{},pw=N.p!=null?(home?N.p:1-N.p):N.pH!=null?(home?N.pH:N.pA):null;nx=`<a href="#g/${s}/${E(N.id)}">${E(day(N.t))} ${home?'vs':'@'} ${E(o.ab||'')}${pw!=null?` · ${Math.round(pw*100)}%`:''}</a>`}
  return `<div class="fvc"><a class="fvh" href="#team/${s}/${E(id)}">${B.logo(m.logo,m.ab)}<span><b>${E(m.s||m.n)}</b><small>${E(SP[s].s||SP[s].n)} · ${E(m.rec||'')}</small></span></a><div class="fvg">${last?`<small>Last</small>${last}`:''}${nx?`<small>Next</small>${nx}`:''}</div></div>`}).join('');
 const pl=P.map(x=>{const [s,id]=x.split(':'),F=Fs[s],p=F&&F.players.find(y=>String(y.id)===id);return p?`<a class="fvp" href="#p/${s}/${E(id)}"><b>${E(p.n)}</b><small>${E(p.tm||'')} · ${BFSC.fmt(p.fp,1)} BFS pts</small></a>`:''}).join('');
 return cards+pl};
B.favStrip=async sports=>{const h=await favCards(sports);return h?`<section class="fvs"><div class="bsech"><h3>Following</h3><a class="bmore" href="#s/all/fav">Favorites →</a></div><div class="fvrow">${h}</div></section>`:''};
// ---------------------------------------------------------------- Favorites: your teams' games, their numbers, the stories about them, and a picker
const PICKL=B.TEAMS;
B.render.fav=async()=>{const o=FV(),mine=o.t.filter(x=>PICKL.includes(x.split(':')[0])),by={};mine.forEach(x=>{const [s,id]=x.split(':');(by[s]=by[s]||[]).push(id)});
 const day=B.etDay(),L=Object.keys(by);
 const [cards,boards,S]=await Promise.all([favCards(PICKL),Promise.all(L.map(async s=>{const D=await B.data(s);const G=await Promise.all([B.addDays(day,-1),day,B.addDays(day,1)].map(d=>B.scoreboard(s,d).catch(()=>[])));return G.flat().filter(g=>g.h&&g.a&&(by[s].includes(String(g.h.id))||by[s].includes(String(g.a.id)))).map(g=>({s,g,D}))})),mine.length?B.data('stories'):null]);
 const seen=new Set(),G=boards.flat().filter(x=>!seen.has(x.s+x.g.id)&&seen.add(x.s+x.g.id)).sort((a,b)=>(a.g.state==='in'?0:a.g.state==='pre'?1:2)-(b.g.state==='in'?0:b.g.state==='pre'?1:2)||new Date(a.g.date)-new Date(b.g.date));
 if(G.some(x=>x.g.state==='in')){clearTimeout(st.timer);const req=st.req;st.timer=setTimeout(()=>{if(req===st.req&&!document.hidden&&document.body.dataset.tab==='hub')B.refresh()},30000)}
 const news=(S&&S.stories||[]).filter(x=>(by[x.sport]||[]).some(id=>String(x.team)===id||(x.teams||[]).map(String).includes(id))).sort((a,b)=>new Date(b.first||b.at)-new Date(a.first||a.at)).slice(0,20);
 const lg=st.favl&&PICKL.includes(st.favl)?st.favl:L[0]||'nfl',D=await B.data(lg),q=(st.favq||'').toLowerCase();
 const T=(D&&D.order||[]).map(id=>[id,D.teams[id]]).filter(([,m])=>m&&(!q||(m.n||'').toLowerCase().includes(q))).sort((a,b)=>SP[lg].coll&&!q?0:(a[1].n||'').localeCompare(b[1].n||'')).slice(0,SP[lg].coll&&!q?48:400);
 setTimeout(()=>{const i=$('favq');if(i)i.oninput=()=>{st.favq=i.value;clearTimeout(st.favt);st.favt=setTimeout(()=>B.render.fav().then(h=>{$('hubbody').innerHTML=h;const j=$('favq');j.focus();j.setSelectionRange(j.value.length,j.value.length)}),250)}},0);
 return `<div class="bday"><h2>Your favorites</h2><span class="bmut">Scores, chances and stories for the teams and players you follow</span></div>${mine.length||o.p.length?'':'<div class="panel favhi"><h3>Follow your teams</h3><p>Pick them below. Their scores, chances and stories then come together on this page, and first on the front page. It is saved on this device, and in your account if you sign in.</p></div>'}
 ${G.length?`<h3 class="nfh">Games</h3><div class="sglist">${G.map(x=>B.gameCard(x.s,x.g,x.D)).join('')}</div>`:''}
 ${cards?`<h3 class="nfh">Your teams and players</h3><div class="fvgrid">${cards}</div>`:''}
 ${news.length?`<h3 class="nfh">Stories about your teams</h3><div class="nlist">${news.map(x=>B.storyRow(x)).join('')}</div>`:''}
 <h3 class="nfh">Add or remove teams</h3><div class="pills favl">${PICKL.map(s=>`<button type="button" class="${s===lg?'on':''}" onclick="BFS.st.favl='${s}';BFS.st.favq='';BFS.refresh()">${E(SPS(s))}</button>`).join('')}</div>
 <input id="favq" class="favq" type="search" placeholder="Find a team by name" aria-label="Find a team" value="${E(st.favq||'')}">
 <div class="favg">${T.map(([id,m])=>{const k=`${lg}:${id}`;return `<div class="favt"><a href="#team/${lg}/${E(id)}">${B.logo(m.logo,m.ab)}<span><b>${E(m.s||m.n)}</b><small>${E(m.rec||'')}</small></span></a>${starBtn('t',k,m.n)}</div>`}).join('')||'<p class="bmut">No team by that name.</p>'}</div>${SP[lg].coll&&!q?`<p class="bmut">The top 48 are shown. Type a name to find any other school.</p>`:''}`};
})();

// ---------------------------------------------------------------- customize the home page
(()=>{const SPN=[['nfl','NFL'],['nba','NBA'],['nhl','NHL'],['mlb','MLB'],['soccer','Soccer'],['wnba','WNBA'],['ncaaf','College football'],['ncaam','College hoops'],['mma','UFC'],['boxing','Boxing']];
 const SEC=[['scores','Live scores strip'],['top','Top stories'],['latest','Latest from BFS'],['heads','Headlines from around the leagues'],['side','Side panels (No. 1 teams, trending)']];
 const KN=[['perf','Big games (insane performances)'],['preview','Previews, upsets and fight recaps'],['power','Rankings, polls and the season (standings tiers, stat and award races)'],['analysis','Analysis (luck, streaks, projections)'],['fantasy','Fantasy (player form, NFL fantasy articles)']];
 function open(){const P=BFS.homePrefs(),on=s=>!P.sports||P.sports.includes(s);
  BFS.ov(`<h2>Customize your home</h2><p class="bmut">Pick what your home page shows. This is saved on this device.</p>
  <h3>Sports</h3><div class="hcsp">${SPN.map(([k,n])=>`<label class="hcchip"><input type="checkbox" data-hs="${k}"${on(k)?' checked':''}><span>${n}</span></label>`).join('')}</div>
  <h3>Sections</h3><div class="hclist">${SEC.map(([k,n])=>`<label class="hcrow"><span>${n}</span><input type="checkbox" class="hcsw" data-hsec="${k}"${P[k]?' checked':''}></label>`).join('')}</div>
  <h3>Kinds of stories</h3><div class="hclist">${KN.map(([k,n])=>`<label class="hcrow"><span>${n}</span><input type="checkbox" class="hcsw" data-hk="${k}"${P.kinds[k]!==0?' checked':''}></label>`).join('')}</div>
  <div class="pgbtns"><button class="btn" type="button" data-hcsave>Save</button><button class="ghost" type="button" data-hcreset>Reset to everything</button></div>`,'story')}
 document.addEventListener('click',e=>{if(e.target.closest('[data-homecust]')){e.preventDefault();open();return}
  if(e.target.closest('[data-hcreset]')){try{localStorage.removeItem('bfs_home')}catch(x){}BFS.closeOv();BFS.refresh();return}
  if(e.target.closest('[data-hcsave]')){const box=document.getElementById('bfsovc');const sp=[...box.querySelectorAll('[data-hs]')].filter(x=>x.checked).map(x=>x.dataset.hs);
   const P={sports:sp.length===SPN.length||!sp.length?null:sp,kinds:{}};box.querySelectorAll('[data-hsec]').forEach(x=>P[x.dataset.hsec]=x.checked?1:0);box.querySelectorAll('[data-hk]').forEach(x=>P.kinds[x.dataset.hk]=x.checked?1:0);
   try{localStorage.setItem('bfs_home',JSON.stringify(P))}catch(x){}BFS.closeOv();if(window.toast)toast('Home page saved','ok');BFS.refresh()}})})();

/* BFS Live Desk: articles written in your browser the moment something happens, straight from ESPN's live feeds, so nothing waits for the
   hourly jobs. Two kinds:
   - recap: a final. Who won and how, the players who decided it, what BFS expected and what comes next (from the game's own box score)
   - wire: a report that just broke. ESPN's headline, credited and linked, with what BFS knows about the player and his team
   The desk sits on top of the News pages and brings itself up to date every minute while the page is open. */
(()=>{
const B=BFS,SP=B.SP,E=BFSC.esc,st=B.st,$=id=>document.getElementById(id);
const pc=p=>Math.round(p*100)+'%',HOURS={nfl:3.2,ncaaf:3.5,nba:2.4,wnba:2.2,ncaam:2.1,nhl:2.6,mlb:2.9},COLL=s=>!!(SP[s]||{}).coll;
const the=(s,t)=>COLL(s)||B.isSoc(s)?t.s:'the '+t.s,The=(s,t)=>{const x=the(s,t);return x[0].toUpperCase()+x.slice(1)},are=s=>COLL(s)||B.isSoc(s)?'is':'are';
const seed=k=>{let h=7;for(const c of String(k))h=(h*31+c.charCodeAt(0))>>>0;return h},pick=(k,...o)=>o[seed(k)%o.length];
const list=L=>L.length<2?L.join(''):L.slice(0,-1).join(', ')+' and '+L[L.length-1];
const ago=t=>{const m=Math.max(1,Math.round((Date.now()-t)/6e4));return m<60?m+'m':m<1440?Math.round(m/60)+'h':Math.round(m/1440)+'d'};
// what counts as a rout or a nail-biter in each sport
const BIG={nba:20,wnba:18,ncaam:20,nfl:21,ncaaf:24,nhl:4,mlb:7},CLOSE={nba:4,wnba:4,ncaam:4,nfl:4,ncaaf:4,nhl:1,mlb:1};
function verb(s,k,m,p,shut){const so=B.isSoc(s);if(p!=null&&p<.36)return pick(k,'stun','upset');if(m>=(so?3:BIG[s]||20))return pick(k,'rout','run away from');if(m<=(so?1:CLOSE[s]||4))return pick(k,'edge','hold off','get past');if(shut)return 'shut out';return pick(k,'beat','take down')}
const one=(s,v)=>COLL(s)||B.isSoc(s)?({beat:'beats',edge:'edges',rout:'routs',stun:'stuns',upset:'upsets','hold off':'holds off','get past':'gets past','take down':'takes down','run away from':'runs away from','shut out':'shuts out'})[v]||v:v;
const past={beat:'beat',edge:'edged',rout:'routed',stun:'stunned',upset:'upset','hold off':'held off','get past':'got past','take down':'took down','run away from':'ran away from','shut out':'shut out'};
const title=(s,g,w,l,p)=>{const v=verb(s,g.id,Math.abs(w.score-l.score),p,+l.score===0&&['nfl','ncaaf','nhl','mlb'].includes(s));return {v,t:`${COLL(s)||B.isSoc(s)?w.s:w.s} ${one(s,v)} ${l.s}, ${w.score}-${l.score}`}};

// ---------------------------------------------------------------- the desk's items
const NEWSY=/\b(trad(e|ed|ing)|sign(s|ed|ing)?|agree[sd]?|extension|contract|out for|season-ending|injur\w*|tear|torn|surgery|sprain|fracture|concussion|ruled out|IR\b|fire[sd]?|firing|hire[sd]?|hiring|suspen\w+|retir\w+|release[sd]?|waive[sd]?|activat\w+|returns?|debut|record|named|promot\w+|call(s|ed) up|clinch\w*|eliminat\w*|bench\w*|start(s|ing)? (at )?(qb|quarterback))\b/i,
 NOT=/\b(dies|died|death|killed|obituary|betting|odds|picks|fantasy|mock draft|power rankings|how to watch|best bets|quiz|grades)\b/i;
async function finals(sports){const today=B.etDay(),h=+new Date().toLocaleString('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}),days=h<14?[today,B.addDays(today,-1)]:[today];
 const L=await Promise.all(sports.filter(s=>s!=='mma'&&s!=='boxing').map(async s=>{const D=SP[s].team?await B.data(s):null,top=new Set((D&&D.order||[]).slice(0,25));const G=(await Promise.all(days.map(d=>B.scoreboard(s,d).catch(()=>[])))).flat();
  return G.filter(g=>g.state==='post'&&g.done!==false&&g.h&&g.a&&g.h.score!=null&&(!SP[s].coll||g.h.rank||g.a.rank||top.has(g.h.id)||top.has(g.a.id))).map(g=>{const H=+g.h.score,A=+g.a.score,tie=H===A,W=H>=A?g.h:g.a,Lo=H>=A?g.a:g.h,ph=B.isSoc(s)?null:B.bfsOdds(s,g,D),pw=ph==null?null:H>=A?ph:1-ph;
   const w={s:W.n,score:Math.max(H,A)},l={s:Lo.n,score:Math.min(H,A)};return {k:'recap',id:`${s}/${g.id}`,sp:s,at:Math.min(Date.now(),+new Date(g.date)+(HOURS[s]||2)*36e5),live:1,logo:W.logo,ab:W.ab,t:tie?`${w.s} and ${l.s} draw ${H}-${A}`:title(s,g,w,l,pw).t+(/OT|SO|\/1\d|extra/i.test(g.detail||'')?/SO/.test(g.detail)?' in a shootout':s==='mlb'?' in extra innings':' in overtime':''),up:pw!=null&&pw<.36}})}));
 return L.flat()}
async function wires(sports){const L=await Promise.all(sports.filter(s=>s!=='boxing').map(s=>B.headlines(s,25,6e4).catch(()=>[])));
 return L.flat().filter(h=>h.id&&h.type!=='Media'&&Date.now()-new Date(h.at)<432e5&&NEWSY.test(h.t)&&!NOT.test(h.t)).map(h=>({k:'wire',id:`${h.sport}/${h.id}`,sp:h.sport,at:+new Date(h.at),t:h.t,img:h.img,brk:Date.now()-new Date(h.at)<72e5}))}
let SEEN=null;
async function items(sports){const [a,b]=await Promise.all([finals(sports),wires(sports)]);const u=new Set();return a.concat(b).filter(x=>!u.has(x.id)&&u.add(x.id)).sort((x,y)=>y.at-x.at)}
const row=(x,neu)=>`<a class="ldr${neu?' new':''}" href="#${x.k}/${E(x.id)}"><time>${ago(x.at)}</time><span class="ldi">${x.k==='recap'?B.logo(x.logo,x.ab):x.img?`<img src="${E(x.img)}" alt="" loading="lazy" onerror="this.remove()">`:''}</span><span><small><b>${E((SP[x.sp]||{}).s||(SP[x.sp]||{}).n||x.sp)}</b> · ${x.k==='recap'?(x.up?'Upset':'Final'):x.brk?'<b class="ldb">Breaking</b>':'Report'}</small><b>${E(x.t)}</b></span></a>`;
function draw(L){const n=st.ldmore?18:6,fresh=x=>SEEN&&!SEEN.has(x.id),h=L.length?`<div class="ldh"><h3><i class="lddot"></i>Live Desk</h3><small class="bmut">Written as it happens · updates by itself</small></div><div class="ldg">${L.slice(0,n).map(x=>row(x,fresh(x))).join('')}</div>${L.length>n?'<button type="button" class="ghost ldm" onclick="BFS.st.ldmore=1;BFS.desk()">More from the desk</button>':''}`:'';SEEN=new Set(L.map(x=>x.id));return h}
let T=0,CUR=[];
B.desk=async(sports,req)=>{if(sports)CUR=sports;clearTimeout(T);const mine=()=>$('ndesk')&&document.body.dataset.tab==='hub'&&st.view==='news'&&(req==null||req===st.req);
 if(!document.hidden){const L=await items(CUR).catch(()=>null);if(!mine())return;if(L){const h=draw(L),el=$('ndesk');el.innerHTML=h;el.hidden=!h}}
 T=setTimeout(()=>{if(mine())B.desk(null,req)},6e4)};

// ---------------------------------------------------------------- a final, written up
const page=(sp,k,t,dek,at,body,foot)=>B.ov(`<article class="bart"><div class="bsp">${E((SP[sp]||{}).n||sp)} · ${k}</div><h1>${E(t)}</h1>${dek?`<p class="bdek">${E(dek)}</p>`:''}<div class="bby"><span class="bbyl">BFS</span><span><b>BFS Live Desk</b><small class="bmut">${E(new Date(at).toLocaleString(undefined,k==='Recap'?{month:'long',day:'numeric'}:{month:'long',day:'numeric',hour:'numeric',minute:'2-digit'}))}</small></span></div>${body}<p class="bmut bfoot">${foot}</p></article>`,'story');
const P=t=>t?`<p>${t}</p>`:'',num=v=>{const m=String(v??'').replace(/,/g,'').match(/-?[\d.]+/);return m?parseFloat(m[0]):null};
const KEYS={nba:['FG%','3PT%','Rebounds','Turnovers','Points in Paint','Fast Break Points'],nfl:['Total Yards','Yards per Play','Turnovers','Possession','3rd down efficiency','Sacks-Yards Lost'],nhl:['Shots','Power Play Goals','Power Play Percentage','Hits','Faceoffs Won'],mlb:['H','HR','LOB']};KEYS.wnba=KEYS.ncaam=KEYS.nba;KEYS.ncaaf=KEYS.nfl;
const PER=(s,i)=>s==='nhl'?['first period','second period','third period'][i]:s==='ncaam'?['first half','second half'][i]:['nba','wnba','nfl','ncaaf'].includes(s)?['first quarter','second quarter','third quarter','fourth quarter'][i]:null;
// how the score moved: the winner's deepest hole, the lead changes and when the winner went ahead for good
function flow(d,wh){const L=(d.scoringPlays||[]).length?d.scoringPlays:(d.plays||[]);let hole=0,ch=0,last=0,go=null,prev=0;for(const x of L){if(x.homeScore==null||x.awayScore==null)continue;const m=(x.homeScore-x.awayScore)*(wh?1:-1);if(m<hole)hole=m;const s=Math.sign(m);if(s&&last&&s!==last)ch++;if(s)last=s;if(m>0&&prev<=0)go=x;prev=m}return {hole:-hole,ch,go,n:L.length}}
const unit=s=>['nba','wnba','ncaam','nfl','ncaaf'].includes(s)?'points':s==='mlb'?'runs':'goals';
async function summary(sport,id){const r=await fetch(`https://site.api.espn.com/apis/site/v2/sports/${SP[sport].e}/summary?event=${encodeURIComponent(id)}`);if(!r.ok)throw 0;return r.json()}
B.recap=async(sport,id)=>{B.ov('<div class="bload">Writing the recap…</div>','story');let d;try{d=await summary(sport,id)}catch(e){B.ov('<div class="panel">ESPN\'s report of this game did not load. Try again in a moment.</div>','story');return}
 const D=SP[sport].team?await B.data(sport):null,c=((d.header||{}).competitions||[])[0]||{},ty=(c.status||{}).type||{},T={};if(ty.state!=='post'||!(c.competitors||[]).length){location.replace('#g/'+sport+'/'+id);return}
 (c.competitors||[]).forEach(x=>{const m=x.team;T[x.homeAway]={id:B.tid(sport,m),eid:String(m.id),ab:m.abbreviation,n:m.displayName,s:COLL(sport)?m.location||m.displayName:m.shortDisplayName||m.name||m.displayName,logo:(m.logos||[{}])[0].href||m.logo,score:+x.score,rec:((x.record||[]).find(r=>r.type==='total')||(x.record||[])[0]||{}).summary,ls:(x.linescores||[]).map(l=>num(l.displayValue??l.value)),home:x.homeAway==='home'}});
 const h=T.home,a=T.away,tie=h.score===a.score,w=h.score>=a.score?h:a,l=w===h?a:h,g={id,h:{...h},a:{...a},neutral:c.neutralSite,date:c.date},so=B.isSoc(sport),k=id,m=w.score-l.score;
 const ph=so?null:B.bfsOdds(sport,g,D),pw=ph==null?null:w===h?ph:1-ph,o3=so&&D?B.bfsOdds3(sport,g,D):null,V=title(sport,g,w,l,pw),np=w.ls.length,reg={nba:4,wnba:4,nfl:4,ncaaf:4,ncaam:2,nhl:3,mlb:9}[sport]||99,ot=np>reg,shoot=/SO/.test(ty.shortDetail||''),F=flow(d,w===h),u=unit(sport),B1=t=>`<b>${E(t)}</b>`,ven=((d.gameInfo||{}).venue||{}).fullName;
 const tt=tie?`${h.s} and ${a.s} draw ${h.score}-${a.score}`:V.t+(shoot?' in a shootout':ot?sport==='mlb'?` in ${np} innings`:' in overtime':'');
 // 1. the result
 let p1=tie?`${B1(The(sport,h))} and ${B1(the(sport,a))} finished level at ${h.score}-${a.score}${ven?' at '+E(ven):''}.`:`${B1(The(sport,w))} ${past[V.v]} ${B1(the(sport,l))} ${w.score}-${l.score}${shoot?' in a shootout':ot?sport==='mlb'?` in ${np} innings`:' in overtime':''}${ven?`${w.home?' at home, at ':' at '}${E(ven)}`:''}.`;
 if(w.rec&&l.rec&&!tie)p1+=` ${The(sport,w)} ${are(sport)} ${E(w.rec)} now, and ${the(sport,l)} ${are(sport)} ${E(l.rec)}.`;
 // 2. how it went
 const how=[];const big={nba:12,wnba:11,ncaam:11,nfl:10,ncaaf:11,nhl:2,mlb:3}[sport]||(so?1:9e9);
 if(!tie&&F.hole>=big)how.push(so||sport==='nhl'||sport==='mlb'?`They had to come from ${F.hole} ${F.hole===1?u.slice(0,-1):u} down to do it`:`They trailed by as many as ${F.hole} and came all the way back`);
 else if(!tie&&F.n>3&&F.hole===0&&m>=(CLOSE[sport]||1)*2)how.push(pick(k,'They never trailed','They led from the first score to the last'));
 if(F.ch>=(['nba','wnba','ncaam'].includes(sport)?10:4))how.push(`the lead changed hands ${F.ch} times`);
 let q='';if(!tie&&PER(sport,0)&&np>=2){const df=w.ls.slice(0,reg).map((v,i)=>[v-(l.ls[i]||0),i]).sort((x,y)=>y[0]-x[0])[0];if(df&&df[0]>=Math.max(2,m*.5)&&df[0]>=(sport==='nhl'?2:6))q=`The ${PER(sport,df[1])} decided it: ${the(sport,w)} won it ${w.ls[df[1]]}-${l.ls[df[1]]||0}.`}
 const fg=F.go;let win='';if(!tie&&fg&&fg.text&&['nfl','ncaaf','nhl','mlb'].includes(sport)||so&&!tie&&fg&&fg.text)win=`The score that put ${the(sport,w)} ahead for good: ${E(String(fg.text).replace(/\s+/g,' ').replace(/[.\s]+$/,''))}${fg.period&&fg.period.number&&PER(sport,fg.period.number-1)?`, in the ${PER(sport,fg.period.number-1)}`:''}.`;
 const p2=[how.length?how.join(', and ').replace(/^./,z=>z.toUpperCase())+'.':'',q,win].filter(Boolean).join(' ');
 // 3. the players
 const lead=t=>{const x=(d.leaders||[]).find(z=>String((z.team||{}).id)===t.eid);const by={};((x&&x.leaders)||[]).filter(z=>(z.leaders||[]).length).slice(0,4).forEach(z=>{const y=z.leaders[0],at=y.athlete||{};if(at.displayName)(by[at.displayName]=by[at.displayName]||{id:at.id,v:[]}).v.push(['nfl','ncaaf','mlb'].includes(sport)?String(y.displayValue||''):`${y.displayValue||''} ${String(z.displayName||z.name||'').toLowerCase()}`.trim().replace(/^(1 \S+)s$/,'$1'))});return Object.entries(by)};
 const say=t=>{const L=lead(t).slice(0,3);return L.length?list(L.map(([n,x])=>`<a href="#p/${sport}/${E(x.id)}"><b>${E(n)}</b></a> (${E(x.v.join(', '))})`)):''},lw=say(w),ll=say(l);
 const p3=[lw?`${pick(k+'l','Leading the way for','The best of it for','Out front for')} ${the(sport,w)}: ${lw}.`:'',ll?`For ${the(sport,l)}: ${ll}.`:''].filter(Boolean).join(' ');
 // 4. the numbers under it
 const bt=((d.boxscore||{}).teams||[]),get=(t,x)=>{const b=bt.find(z=>String((z.team||{}).id)===t.eid);const s=((b&&b.statistics)||[]).find(z=>[z.label,z.abbreviation,z.name].includes(x)||(z.label||'').toLowerCase()===x.toLowerCase());return s&&s.displayValue},rows=(so?['Possession','SHOTS','ON GOAL','Corner Kicks','Fouls']:KEYS[sport]||[]).map(x=>[x,get(w,x),get(l,x)]).filter(r=>r[1]!=null&&r[2]!=null);
 const tb=rows.length>1?`<h3>By the numbers</h3><div class="btw"><table class="bxt"><thead><tr><th></th><th>${E(w.ab)}</th><th>${E(l.ab)}</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${E(r[0][0].toUpperCase()+r[0].slice(1).replace(/^HOTS|^N GOAL/,z=>z.toLowerCase()))}</td><td>${E(r[1])}</td><td>${E(r[2])}</td></tr>`).join('')}</tbody></table></div>`:'';
 // 5. what BFS expected, and what is next
 let p5='';if(pw!=null)p5=pw<.36?`BFS gave ${the(sport,w)} only a ${pc(pw)} chance before the game, so this one goes down as an upset.`:pw>.64?`BFS had ${the(sport,w)} as ${pw>.8?'heavy ':''}favorites at ${pc(pw)}.`:pw<.46?`BFS leaned the other way: it gave ${the(sport,w)} ${pc(pw)}.`:pw>.54?`BFS leaned toward ${the(sport,w)}, at ${pc(pw)}.`:`BFS saw a coin flip coming: it had ${the(sport,w)} at ${pc(pw)}.`;
 else if(o3){const v=tie?o3.d:w===h?o3.h:o3.a;if(v!=null)p5=`Before kickoff BFS gave ${tie?'a draw':'this result'} ${pc(v)}.`}
 const pr=t=>D&&D.teams&&D.teams[t.id],nx=t=>{const n=D&&(D.next||[]).find(z=>(z.h===t.id||z.a===t.id)&&String(z.id)!==String(id)&&z.state!=='post');if(!n)return '';const ho=n.h===t.id,o=D.teams[ho?n.a:n.h];if(!o)return '';const p=so?null:n.p==null?null:ho?n.p:1-n.p;return `${The(sport,t)} ${COLL(sport)||so?'plays':'play'} ${COLL(sport)||so?E(o.s||o.n):'the '+E(o.s||o.n)} next, ${ho?'at home':'on the road'}${p!=null?` (BFS: ${pc(p)} to win)`:''}.`};
 const pw_=[w,l].map(t=>pr(t)?`${the(sport,t)} No. ${pr(t).rk}`:'').filter(Boolean),p6=(pw_.length===2?`BFS Power has ${pw_[0]} and ${pw_[1]}. `:'')+[nx(w),nx(l)].filter(Boolean).join(' ');
 const S=(d.seasonseries||[])[0],p7=S&&S.summary&&!so&&!/^Series/.test(S.summary)?E(S.summary)+'.':'';
 page(sport,'Recap',tt,tie?'':pw!=null&&pw<.36?`BFS gave them ${pc(pw)} before the game.`:how[0]?how[0].replace(/^./,z=>z.toUpperCase())+'.':'',Math.min(Date.now(),+new Date(c.date)+(HOURS[sport]||2)*36e5),
  P(p1+(p2?' '+p2:''))+P(p3)+tb+(p5||p6||p7?`<h3>What it means</h3>`:'')+P([p5,p7].filter(Boolean).join(' '))+P(p6)+`<p><a class="ghost" href="#g/${sport}/${E(id)}">Full box score</a></p>`,'Written by BFS from ESPN\'s official box score as soon as the game went final. The win chances are BFS\'s own, from before the game.')};

// ---------------------------------------------------------------- a report, with what BFS knows
B.wire=async(sport,id)=>{const H=await B.headlines(sport,25).catch(()=>[]),x=H.find(z=>String(z.id)===String(id));if(!x){location.replace(`#s/${sport}/news`);return}
 const [D,R]=await Promise.all([SP[sport].team?B.data(sport):null,B.PRANKS&&B.PRANKS.includes(sport)?B.data('pr_'+sport):null]),C=[],[he,his,him]=sport==='wnba'?['she','her','her']:['he','his','him'];
 const team=t=>D&&D.teams&&(D.teams[t]||Object.values(D.teams).find(z=>z.eid===t)),abT=ab=>D&&Object.entries(D.teams||{}).find(([,z])=>z.ab===ab),shown=new Set();
 for(const p of (x.p||[]).slice(0,3)){const r=R&&R.players.find(z=>String(z.e)===String(p.id));if(!r)continue;const at=abT(r.t),m=at&&at[1];if(at)shown.add(at[0]);const L=R.cols.map((c,i)=>[c,r.st[i]]).filter(([c,v])=>v!=null&&(!c.g||String(c.g).split(',').includes(r.g)||r.g.startsWith(c.g))).slice(0,6);
  C.push(`<section class="panel wpl"><a class="bph" href="#p/${sport}/${E(p.id)}"><span class="bface"><img src="https://a.espncdn.com/i/headshots/${SP[sport].hs||'nba'}/players/full/${E(p.id)}.png" alt="" onerror="this.remove()"></span><b>${E(r.n)}</b><small class="bmut">${E(m?m.n:r.t)}</small></a><div class="bstat">${L.map(([c,v])=>`<div><small>${E(c.n)}</small><b>${E((+v).toFixed(c.d||0))}</b></div>`).join('')}</div><p>${E(r.n)} is <b>No. ${r.rk||r.rp}</b> ${r.rk?'in the league':`at ${his} position`} in BFS's player rankings${r.rks?`, and No. ${r.rks} on this season alone`:''}${r.out?`. ESPN lists ${him} as ${E(String(r.out).toLowerCase())}`:''}.</p></section>`)}
 const TL=[...new Set([...shown,...(x.tm||[]).map(t=>sport==='nfl'?(abT(({WSH:'WAS',LAR:'LA'})[t.ab]||t.ab)||[])[0]:team(String(t.id))?String(t.id):null).filter(Boolean)])].slice(0,2),out=TL.map(t=>{const m=D.teams[t],n=(D.next||[]).find(g=>g.h===t||g.a===t),ho=n&&n.h===t,o=n&&D.teams[ho?n.a:n.h],p=n&&n.p!=null?(ho?n.p:1-n.p):null;
  return `<p><a href="#team/${sport}/${E(t)}"><b>${E(m.n)}</b></a>: ${E(m.rec)}, No. ${m.rk} in BFS Power${o?`. Next: ${ho?'home to':'at'} ${E(o.n)}${p!=null?`, where BFS gives them ${pc(p)}`:''}`:''}.</p>`}).join('');
 page(sport,Date.now()-new Date(x.at)<72e5?'<b class="ldb">Breaking</b>':'Report',x.t,'',x.at,`${x.img?`<img class="wimg" src="${E(x.img)}" alt="" onerror="this.remove()">`:''}<p>ESPN reports: “${E(x.t)}” ${x.by?`The story is by ${E(x.by)}. `:''}<a href="${E(x.u)}" target="_blank" rel="noopener">Read the full report on ESPN →</a></p>${C.length?`<h3>${C.length>1?'The players':`Who ${he} is this season`}</h3>`+C.join(''):''}${out?`<h3>${TL.length>1?'The teams':C.length?his[0].toUpperCase()+his.slice(1)+' team':'The team'}</h3>`+out:''}`,'The headline is ESPN\'s, quoted and linked. Every number is BFS\'s. When more outlets report the same story, BFS\'s news desk writes the full explainer.')};
})();

/* BFS player cards. Every player has two, and each links to the other:
   - the profile card, #p/<sport>/<id>: who the player is, this season, the splits and career, the game log, honors, news, and where
     the player stands in BFS's award races and ESPN's league ranks. Opened from scores, box scores, leaders, team pages, stories and search.
   - the fantasy card: #pl/<sport>/<id> for the NBA, NHL and MLB (built here), #players/<id> for the NFL (the NFL tools). Opened
     from the fantasy sections: value, projection and how it is built, the week ahead, form, fantasy game log and matchups.
   Profile data comes live from ESPN's public athlete pages (the same source as the box scores); fantasy numbers are BFS's. */
(()=>{const B=BFS,SP=B.SP,E=BFSC.esc,fmt=BFSC.fmt;
const API=(sp,id,x='')=>`https://site.web.api.espn.com/apis/common/v3/sports/${SP[sp].e}/athletes/${encodeURIComponent(id)}${x}`;
const MEMO={};
async function J(u){if(MEMO[u])return MEMO[u];const p=(async()=>{try{const c=new AbortController(),t=setTimeout(()=>c.abort(),9000);const r=await fetch(u,{signal:c.signal});clearTimeout(t);return r.ok?await r.json():null}catch(e){return null}})();MEMO[u]=p;const v=await p;if(!v)delete MEMO[u];return v}
const FANT=['nba','nhl','mlb'];
const NFLAB={WSH:'WAS',LAR:'LA'};
const teamKey=(sp,t)=>!t?null:sp==='nfl'?(NFLAB[t.abbreviation]||t.abbreviation):String(t.id);
// the NFL tools key players by their NFL id; ESPN ids map to them through each player's eid
function nflByEid(eid){if(typeof PI==='undefined')return null;for(const k in PI){const p=PI[k];if(p&&String(p.eid)===String(eid))return k}return null}
async function fantasyHref(sp,id){if(sp==='nfl'){const g=nflByEid(id);return g?`#players/${g}`:null}
 if(!FANT.includes(sp))return null;const F=await B.data(sp+'_fantasy');return F&&F.players.some(p=>String(p.id)===String(id))?`#pl/${sp}/${id}`:null}
B.profileHref=(sp,id)=>`#p/${sp}/${id}`;
const star=(k,key,what)=>B.starBtn?B.starBtn(k,key,what):'';
const ago=iso=>{const m=(Date.now()-new Date(iso))/6e4;return !isFinite(m)?'':m<60?`${Math.max(1,Math.round(m))} min ago`:m<1440?`${Math.round(m/60)} hr ago`:`${Math.round(m/1440)} d ago`};
const learn=(t,ps)=>`<aside class="blearn"><b>${E(t)}</b>${ps.map(p=>`<p>${p}</p>`).join('')}</aside>`;

// ---------------------------------------------------------------- the game log (both cards)
const GLC=(sp,lab)=>sp==='nba'||sp==='wnba'||sp==='ncaam'?['MIN','PTS','REB','AST','STL','BLK','TO','FG','3PT']:sp==='nhl'?(lab.includes('SA')||lab.includes('GA')?['GA','SA','SV','SV%','TOI']:['G','A','PTS','+/-','S','PIM','PPG','TOI/G'])
 :sp==='mlb'?(lab.includes('IP')?['IP','H','R','ER','BB','K','HR','ERA']:['AB','R','H','HR','RBI','BB','SO','SB','AVG']):null;
// ESPN's default NBA points scoring, from a game-log line: PTS + 3PM + 2·FGM − FGA + FTM − FTA + REB + 2·AST + 4·STL + 4·BLK − 2·TO
function nbaFP(lab,st){const v=k=>{const i=lab.indexOf(k);return i<0?null:st[i]};const mk=s=>{const m=String(s||'').match(/^(\d+)-(\d+)$/);return m?[+m[1],+m[2]]:null};
 const fg=mk(v('FG')),tp=mk(v('3PT')),ft=mk(v('FT'));const n=k=>{const x=parseFloat(v(k));return isFinite(x)?x:null};
 if(!fg||!tp||!ft||[n('PTS'),n('REB'),n('AST'),n('STL'),n('BLK'),n('TO')].some(x=>x==null))return null;
 return n('PTS')+tp[0]+2*fg[0]-fg[1]+ft[0]-ft[1]+n('REB')+2*n('AST')+4*n('STL')+4*n('BLK')-2*n('TO')}
async function gameLog(sp,id,fantasy){const j=await J(API(sp,id,'/gamelog'));if(!j)return '';
 const lab=j.labels||[],EV=j.events||{},stp=(j.seasonTypes||[]).find(x=>/regular/i.test(x.displayName||''))||(j.seasonTypes||[])[0];if(!stp||!lab.length)return '';
 const rows=[];(stp.categories||[]).forEach(c=>(c.events||[]).forEach(e=>{if(e&&e.eventId&&Array.isArray(e.stats))rows.push(e)}));if(!rows.length)return '';
 const want=GLC(sp,lab),cols=(want?want.map(k=>lab.indexOf(k)).filter(i=>i>=0):lab.map((_,i)=>i)).slice(0,10);const last=rows.slice(0,10);
 const fp=fantasy&&sp==='nba'?last.map(e=>nbaFP(lab,e.stats)):null;
 const chart=fp&&fp.every(x=>x!=null)?BFSC.draw({type:'bars',title:'Fantasy points, game by game',y:'fantasy points',bars:last.slice().reverse().map((e,i)=>{const g=EV[e.eventId]||{};return {x:g.gameDate?new Date(g.gameDate).toLocaleDateString(undefined,{month:'short',day:'numeric'}):'',v:fp[last.length-1-i],hi:false,tip:`${g.atVs||''} ${(g.opponent||{}).abbreviation||''} ${g.gameResult||''} ${g.score||''}`}})}):'';
 return `<section class="panel plx"><h3>Last ${last.length} games <small class="bmut">${E(stp.displayName||'')}</small></h3>${chart}<div class="btw"><table class="bxt"><thead><tr><th>Date</th><th>Opp</th><th>Result</th>${fp?'<th title="ESPN default points scoring">FPTS</th>':''}${cols.map(i=>`<th>${E(lab[i])}</th>`).join('')}</tr></thead><tbody>${last.map((e,r)=>{const g=EV[e.eventId]||{},o=g.opponent||{};
  return `<tr><td>${g.gameDate?E(new Date(g.gameDate).toLocaleDateString(undefined,{month:'numeric',day:'numeric'})):''}</td><td>${E((g.atVs||'')+' '+(o.abbreviation||''))}</td><td class="${g.gameResult==='W'?'bxw':g.gameResult==='L'?'bxl':''}">${E((g.gameResult||'')+' '+(g.score||''))}</td>${fp?`<td><b>${fp[r]==null?'–':fmt(fp[r],1)}</b></td>`:''}${cols.map(i=>`<td>${E(e.stats[i]??'')}</td>`).join('')}</tr>`}).join('')}</tbody></table></div>
  ${fp?'<p class="bmut">FPTS: fantasy points in ESPN\'s default scoring (points 1, three-pointers 1, field goals made 2 and missed −1, free throws made 1 and missed −1, rebounds 1, assists 2, steals 4, blocks 4, turnovers −2).</p>':''}</section>`}

// ---------------------------------------------------------------- advanced stats (profile card)
// [label, what it means, format: 'p1' = percent from a share, 'p0' = already a percent, 's' = signed, 'n' = plain number; digits; BFS-made?]
const ADV={
 bpm:['BPM','Box Plus/Minus: points per 100 possessions the player adds over an average player, estimated from his box scores with Basketball-Reference\'s BPM 2.0 method. 0 is average, +5 is All-Star level, +10 is MVP level, −2 is replacement level.','s',1],
 obpm:['Offensive BPM','The offensive half of BPM: points per 100 possessions added on offense.','s',1],
 dbpm:['Defensive BPM','The defensive half of BPM (BPM minus offensive BPM). Box scores only see blocks, steals and rebounds, so this is the roughest of the three.','s',1],
 vorp:['VORP','Value Over Replacement Player: (BPM + 2) × the share of his team\'s minutes he played × the share of the season played so far. It counts total value, so it rewards staying on the floor. Around 2.7 wins per VORP point.','n',1],
 ts:['True shooting %','Points per shooting chance: points ÷ (2 × (field-goal attempts + 0.44 × free-throw attempts)). It counts threes and free throws, so it is the fairest one-number shooting stat.','p1',1],
 efg:['Effective FG %','Field-goal % with each made three counted as 1.5 makes (a three is worth 1.5 twos).','p1',1],
 usg:['Usage %','The share of his team\'s possessions he finishes with a shot, free throws or a turnover while he is on the floor. 20% is average; stars sit near 30%.','p0',1],
 astp:['Assist %','The share of his teammates\' made baskets he assisted while on the floor.','p0',1],
 trbp:['Rebound %','The share of all available rebounds (both teams\' misses) he grabbed while on the floor.','p0',1],
 sva:['BFS Shot Value Added (per 100)','A BFS stat. Points he scores per 100 possessions beyond what a league-average shooter would score on the same number of shot attempts (field goals + 0.44 × free throws). It joins volume and efficiency: big numbers need both.','s',1,1],
 sva_tot:['BFS Shot Value Added (season)','The same BFS stat for the whole season: points scored minus what a league-average shooter scores on his shot attempts.','s',0,1],
 epa_db:['EPA per dropback','Expected Points Added on each pass attempt or sack. EPA compares the down, distance and field position before and after the play: a 3rd-and-8 conversion is worth more than a 2-yard checkdown. 0.10 is good, 0.20+ is elite.','s',2],
 cpoe:['CPOE','Completion % Over Expected: how much more often his passes are caught than an average QB\'s would be on the same throws (depth, location, pressure). +3 is very good.','s',1],
 anya:['ANY/A','Adjusted Net Yards per Attempt: (pass yards + 20 × TD − 45 × INT − sack yards) ÷ (attempts + sacks). Yards per throw with touchdowns, interceptions and sacks priced in.','n',1],
 adot:['Average depth of target','How far past the line of scrimmage his passes travel in the air, on average.','n',1],
 sack_rate:['Sack rate','Sacks per dropback. Lower is better (the percentile is flipped). Part line, part quarterback.','p0',1],
 epa_car:['EPA per carry','Expected Points Added on each run. Most runs lose expected points, so anything above 0 is very good.','s',2],
 ypc:['Yards per carry','Rushing yards ÷ carries.','n',1],
 tgt_sh:['Target share','The share of his team\'s targets thrown his way in the games he played.','p1',1],
 ay_sh:['Air yards share','The share of his team\'s air yards (yards thrown past the line before the catch) aimed at him.','p1',1],
 wopr:['WOPR','Weighted Opportunity Rating: 1.5 × target share + 0.7 × air yards share. The best one-number measure of a receiver\'s role; 0.7+ is an alpha.','n',2],
 racr:['RACR','Receiver Air Conversion Ratio: receiving yards ÷ air yards targeted at him. Above 1 means he adds yards after the catch or catches deep balls at a high rate.','n',2],
 rec_adot:['Average depth of target','How far downfield he is targeted, on average.','n',1],
 epa_tgt:['EPA per target','Expected Points Added each time he is targeted, including incompletions.','s',2],
 yac_rec:['YAC per catch','Yards after the catch per reception.','n',1],
 catch:['Catch rate','Catches ÷ targets.','p0',1],
 epar:['BFS EPA Over Replacement','A BFS stat, the NFL\'s answer to VORP: his total EPA minus what a replacement-level player at his position (the 20th percentile of this season\'s regulars in EPA per play) would add on the same number of plays.','s',0,1],
 havoc:['BFS Havoc plays','A BFS count of drive-wrecking plays: sacks + tackles for loss + interceptions + passes defended + forced fumbles.','n',0,1],
 havoc_g:['BFS Havoc plays per game','Havoc plays ÷ games played.','n',2,1],
 qbh_g:['QB hits per game','Hits on the quarterback as (or just after) he throws, per game. Pressure that the sack total misses.','n',2],
 p60:['Points per 60','Points per 60 minutes on the ice. It removes ice time from the comparison.','n',2],
 g60:['Goals per 60','Goals per 60 minutes on the ice.','n',2],
 s60:['Shots per 60','Shots on goal per 60 minutes on the ice.','n',1],
 shp:['Shooting %','Goals ÷ shots on goal. League average is about 10%; very high numbers tend to come down.','p0',1],
 toi:['Ice time a game','Minutes on the ice per game: how much his coach trusts him.','n',1],
 hit60:['Hits per 60','Body checks per 60 minutes.','n',1],
 blk60:['Blocks per 60','Shots blocked per 60 minutes.','n',1],
 fo:['Faceoff %','Faceoffs won ÷ faceoffs taken this season, for players who take at least four a game.','p0',1],
 por82:['BFS Points Over Replacement /82','A BFS stat: points per 60 above a replacement-level player at his position (the 20th percentile of regular forwards or defensemen), times his minutes a game, over an 82-game season.','s',1,1],
 svp:['Save %','Saves ÷ shots against.','n',3],
 essv:['Even-strength save %','Save % at 5-on-5 and other even strength. It strips out power plays, where shots are harder, so it is fairer between goalies.','n',3],
 gsaa:['Goals saved above average','Goals he kept out compared with a league-average save % on the same number of shots.','s',1],
 gsaa60:['GSAA per 60','Goals saved above average per 60 minutes.','s',2],
 gaa:['Goals against average','Goals allowed per 60 minutes. Lower is better (the percentile is flipped); it depends on the defense in front of him too.','n',2]};
const SHORT={sva:'Shot value /100',sva_tot:'Shot value (yr)',epar:'EPA over repl.',por82:'Pts over repl.',havoc_g:'Havoc a game',havoc:'Havoc plays',epa_db:'EPA/dropback',obpm:'Off. BPM',dbpm:'Def. BPM',ts:'True shooting',efg:'Effective FG',essv:'Even-str. SV%',gsaa60:'GSAA/60',rec_adot:'Depth of target',tgt_sh:'Target share',ay_sh:'Air yards share',qbh_g:'QB hits a game',sack_rate:'Sack rate',hit60:'Hits/60',blk60:'Blocks/60',toi:'TOI a game',adot:'Depth of target',yac_rec:'YAC a catch',epa_car:'EPA/carry',epa_tgt:'EPA/target'};
const HDEC={'GP':0,'PTS':0,'BFS SVA':0,'BFS EPA-R':0,'Havoc':0,'EPA/play':2,'WOPR':2,'P/60':2};
const hfmt=(c,v,row)=>{if(v==null)return '–';if(typeof v!=='number')return String(v);if(c==='TS%')return fmt(100*v,1);if(c==='CPOE / Tgt share')return row&&row[3]==='QB'?BFSC.sgn(v,1):fmt(100*v,1)+'%';const d=HDEC[c];return d==null?fmt(v,1):fmt(v,d)};
const ord=n=>{const t=n%100,u=n%10;return n+(t>=11&&t<=13?'th':u===1?'st':u===2?'nd':u===3?'rd':'th')};
const advFmt=(k,v)=>{const d=ADV[k];if(!d||v==null)return '–';const [,,f,n]=d;return f==='p1'?fmt(100*v,n)+'%':f==='p0'?fmt(v,n)+'%':f==='s'?BFSC.sgn(v,n):fmt(v,n)};
function advBlock(sp,A,id){const p=A&&A.players&&A.players[String(id)];if(!p||!p.s)return '';
 const ks=Object.keys(p.s).filter(k=>ADV[k]),pc=ks.filter(k=>p.s[k][1]!=null);
 return `<section class="panel plx pfadv"><h3>Advanced <small class="bmut">${E(A.season||'')}${p.pos?` · ${E(p.pos)}`:''}</small></h3>
  <div class="bstat pfst">${ks.map(k=>`<div class="${ADV[k][4]?'bfsst':''}"><small>${E(ADV[k][0])}${ADV[k][4]?' <em class="bfstag">BFS</em>':''}</small><b>${advFmt(k,p.s[k][0])}</b>${p.s[k][1]!=null?`<small>${ord(p.s[k][1])} percentile</small>`:''}</div>`).join('')}</div>
  ${pc.length>=3?BFSC.draw({type:'pctl',title:`Percentile among ${p.pos?E(p.pos)+'s':'regulars'} this season`,rows:pc.map(k=>({k:SHORT[k]||ADV[k][0].replace(/^BFS /,''),v:p.s[k][1]})),note:'50 = the middle regular. Higher is always better (stats where low is good are flipped).'}):`<p class="bmut">${p.q?'':'Not enough playing time yet for percentiles ('+E(A.qual||'regulars only')+').'}</p>`}
  <details class="bexp"><summary>What each stat means</summary>${ks.map(k=>`<p><b>${E(ADV[k][0])}</b>: ${E(ADV[k][1])}</p>`).join('')}<p class="bmut">Percentiles compare him with this season's regulars at his position (${E(A.qual||'')}). Computed by BFS from ${sp==='nfl'?'nflverse play-by-play totals':sp==='nhl'?'NHL box scores':'ESPN box scores'}${sp==='nba'||sp==='wnba'?'; BPM and VORP follow Basketball-Reference\'s BPM 2.0 method and match its published 2025-26 numbers to within about 0.2 points on average'+(sp==='wnba'?' (the NBA formula, applied to WNBA box scores)':''):''}.</p></details></section>`}
// MLB: ESPN carries Baseball-Reference's WAR and its own advanced line; BFS adds BABIP, K% and two BFS stats
function mlbAdv(j){if(!j||!j.categories)return '';const cat=n=>j.categories.find(c=>c.name===n),last=c=>{const s=c&&(c.statistics||[]);return s&&s.length?s[s.length-1]:null};
 const val=(c,lab)=>{const r=last(c);if(!r)return null;const i=(c.labels||[]).indexOf(lab);if(i<0)return null;const x=parseFloat(String(r.stats[i]).replace(/,/g,''));return isFinite(x)?x:null};
 const out=[];const add=(l,v,d,bfs)=>{if(v!=null&&isFinite(v))out.push([l,v,d,bfs])};
 const B_=cat('career-batting'),X=cat('expanded-batting'),A=cat('advanced-batting');let yr='';
 if(B_&&last(B_)){yr=(last(B_).season||{}).displayName||'';const g=l=>val(B_,l),x=l=>val(X,l),a=l=>val(A,l);
  const PA=x('PA'),AB=g('AB'),H=g('H'),HR=g('HR'),SO=g('SO')??g('K'),BB=g('BB'),HBP=g('HBP'),SF=x('SF'),TB=x('TB'),SB=g('SB'),CS=g('CS');
  add('WAR',a('WAR')??g('WAR'),'Wins Above Replacement (Baseball-Reference\'s, via ESPN): wins he added over a freely available replacement player. 2 is a solid starter, 5 an All-Star, 8+ an MVP season.');
  add('Offensive WAR',a('OWAR'),'The batting and baserunning part of WAR.');
  add('Isolated power',a('ISOP'),'Slugging % minus batting average: extra bases per at-bat. .200+ is real power.');
  add('Runs created per 27 outs',a('RC/27'),'Bill James\'s runs created, scaled to a full game of 27 outs: how many runs a lineup of nine of him would score.');
  if(PA&&SO!=null)add('Strikeout %',100*SO/PA,'Strikeouts ÷ plate appearances.');if(PA&&BB!=null)add('Walk %',100*BB/PA,'Walks ÷ plate appearances.');
  const bd=AB!=null&&SO!=null&&HR!=null?AB-SO-HR+(SF||0):null;if(bd>0&&H!=null)add('BABIP',(H-HR)/bd,'Batting average on balls in play: (H − HR) ÷ (AB − K − HR + SF). League average is near .290; far above or below usually drifts back.');
  if(PA&&TB!=null)add('BFS Bases per PA',(TB+(BB||0)+(HBP||0)+(SB||0)-(CS||0))/PA,'A BFS stat: every base he gets himself per plate appearance: total bases + walks + hit by pitch + steals − caught stealing, ÷ plate appearances.',1)}
 const P=j.categories.find(c=>/pitching/.test(c.name)&&!/post|expanded|advanced|opponent/.test(c.name));
 if(P&&last(P)&&!out.length){yr=(last(P).season||{}).displayName||'';const g=l=>val(P,l);const IP=g('IP'),K=g('K')??g('SO'),BB=g('BB'),HR=g('HR');
  const ipo=IP!=null?Math.floor(IP)+(Math.round((IP%1)*10))/3:null;   // 6.2 innings = 6 2/3
  const AP=j.categories.find(c=>/advanced-pitching/.test(c.name));if(AP)(AP.labels||[]).forEach((l,i)=>{if(/WAR/.test(l))add(l==='WAR'?'WAR':l,val(AP,l),'Wins Above Replacement (Baseball-Reference\'s, via ESPN).')});
  if(ipo>0){if(K!=null)add('K per 9',9*K/ipo,'Strikeouts per nine innings.');if(BB!=null)add('BB per 9',9*BB/ipo,'Walks per nine innings.');if(K!=null&&BB)add('K/BB',K/BB,'Strikeouts per walk.');if(HR!=null)add('HR per 9',9*HR/ipo,'Home runs allowed per nine innings.');
   if(K!=null&&BB!=null&&HR!=null)add('BFS Control Score',9*(K-BB-HR)/ipo,'A BFS stat: (strikeouts − walks − home runs) per nine innings. The three outcomes a pitcher controls most, in one number; 5+ is ace territory.',1)}}
 if(!out.length)return '';
 return `<section class="panel plx pfadv"><h3>Advanced <small class="bmut">${E(yr)}</small></h3><div class="bstat pfst">${out.map(([l,v,,b])=>`<div class="${b?'bfsst':''}"><small>${E(l)}${b?' <em class="bfstag">BFS</em>':''}</small><b>${Math.abs(v)<1&&!/WAR|9|K\/BB|Score/.test(l)?fmt(v,3).replace(/^0\./,'.'):/%/.test(l)?fmt(v,1)+'%':fmt(v,/WAR/.test(l)?1:2)}</b></div>`).join('')}</div>
  <details class="bexp"><summary>What each stat means</summary>${out.map(([l,,d])=>`<p><b>${E(l)}</b>: ${E(d)}</p>`).join('')}</details></section>`}
// soccer: per-appearance rates and finishing from ESPN's season line
function socAdv(S){if(!S||!S.splits||!S.splits.length)return '';const lab=S.labels||[],r=S.splits[0],v=k=>{const i=lab.indexOf(k);if(i<0)return null;const x=parseFloat(String(r.stats[i]).replace(/,/g,''));return isFinite(x)?x:null};
 const ap=v('APP')??v('GP')??v('STRT'),G=v('G'),A=v('A'),SH=v('SH'),ST=v('ST');const out=[];const add=(l,x,d,b,f)=>{if(x!=null&&isFinite(x))out.push([l,x,d,b,f])};
 if(ap)add('Goals + assists per appearance',((G||0)+(A||0))/ap,'Goal involvements per game he appeared in.',0,2);
 if(SH)add('Shot conversion',100*(G||0)/SH,'Goals ÷ shots. Around 10% is typical in Europe\'s top leagues.',0,1);
 if(SH&&ST!=null)add('Shots on target',100*ST/SH,'Share of his shots that were on target.',0,1);
 if(ap&&SH)add('Shots per appearance',SH/ap,'Shots per game he appeared in.',0,1);
 if(SH&&G!=null)add('BFS Finishing Edge',G-.1*SH,'A BFS stat: goals minus what a typical finisher scores on the same number of shots (1 in 10). Positive = he finishes better than his shot count says. It ignores shot quality, so penalty takers and poachers rate high.',1,1);
 if(!out.length)return '';return `<section class="panel plx pfadv"><h3>Advanced <small class="bmut">${E(r.displayName||'')}</small></h3><div class="bstat pfst">${out.map(([l,x,,b,n])=>`<div class="${b?'bfsst':''}"><small>${E(l)}${b?' <em class="bfstag">BFS</em>':''}</small><b>${/conversion|target/.test(l)?fmt(x,n)+'%':b?BFSC.sgn(x,n):fmt(x,n)}</b></div>`).join('')}</div>
  <details class="bexp"><summary>What each stat means</summary>${out.map(([l,,d])=>`<p><b>${E(l)}</b>: ${E(d)}</p>`).join('')}</details></section>`}

// ---------------------------------------------------------------- past seasons: every season of his career, from ESPN (all sports), plus BFS's advanced history
const CHARTK=['PTS','WAR','OPS','YDS','G','REC','SV%','ERA'];
async function pastSeasons(sp,id,q,A){const j=await J(API(sp,id,'/stats'+(q?'?'+q:'')));const H=A&&A.hist&&A.hist.rows&&A.hist.rows[String(id)];
 const cats=((j&&j.categories)||[]).filter(c=>(c.statistics||[]).length&&(c.labels||[]).length);if(!cats.length&&!H)return '';
 const TM=j&&j.teams?(Array.isArray(j.teams)?j.teams:Object.values(j.teams)):[];const tab=(s)=>{const t=TM.find(x=>x&&(x.slug===s.teamSlug||String(x.id)===String(s.teamId)));return t?(t.abbreviation||t.shortDisplayName||''):''};
 const gl={};((j&&j.glossary)||[]).forEach(g=>{if(g.abbreviation)gl[g.abbreviation]=g.displayName});
 const filt=((j&&j.filters)||[]).filter(f=>(f.options||[]).length>1);
 const fbar=filt.map(f=>`<span class="pfseg">${f.options.map(o=>`<button type="button" class="${String(o.value)===String(f.value)?'on':''}" data-pfq="${E(f.name+'='+o.value)}">${E(o.displayValue)}</button>`).join('')}</span>`).join('');
 const tabs=cats.map((c,i)=>`<button type="button" class="${i?'':'on'}" data-pft="${i}">${E(c.displayName||c.name)}</button>`).join('')+(H?`<button type="button" class="${cats.length?'':'on'}" data-pft="adv">BFS advanced</button>`:'');
 const panes=cats.map((c,i)=>{const rows=c.statistics.slice().reverse(),seen={};rows.forEach(r=>{const y=(r.season||{}).displayName;seen[y]=(seen[y]||0)+1});
  const ki=CHARTK.map(k=>c.labels.indexOf(k)).find(x=>x>=0);
  const ch=ki!=null&&rows.length>=2?BFSC.draw({type:'bars',title:`${c.labels[ki]} by season`,y:gl[c.labels[ki]]||c.labels[ki],bars:rows.slice().reverse().map(r=>{const y=(r.season||{}).displayName||'';const v=parseFloat(String(r.stats[ki]).replace(/,/g,''));return {x:seen[y]>1?`${y} ${tab(r)}`:y,v:isFinite(v)?v:0,hi:false,tip:`${y} ${tab(r)}: ${r.stats[ki]}`}})}):'';
  return `<div class="pfpane" data-pfp="${i}" ${i?'hidden':''}>${ch}<div class="btw"><table class="bxt"><thead><tr><th>Season</th><th>Team</th>${c.labels.map(l=>`<th title="${E(gl[l]||'')}">${E(l)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr><td><b>${E((r.season||{}).displayName||'')}</b></td><td>${E(tab(r))}</td>${(r.stats||[]).map(v=>`<td>${E(v)}</td>`).join('')}</tr>`).join('')}${(c.totals||[]).length===c.labels.length?`<tr class="pftot"><td><b>Career</b></td><td></td>${c.totals.map(v=>`<td><b>${E(v)}</b></td>`).join('')}</tr>`:''}</tbody></table></div></div>`}).join('');
 const hp=H?`<div class="pfpane" data-pfp="adv" ${cats.length?'hidden':''}><div class="btw"><table class="bxt"><thead><tr>${A.hist.cols.map(c=>`<th>${E(c)}</th>`).join('')}</tr></thead><tbody>${H.slice().reverse().map(r=>`<tr>${r.map((v,i)=>`<td>${i?E(hfmt(A.hist.cols[i],v,r)):'<b>'+E(v)+'</b>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <p class="bmut">BFS's advanced numbers for his past seasons (the last ${sp==='nfl'?'ten':'ten'} seasons BFS has box scores for; this season is in the Advanced section above). ${sp==='nba'||sp==='wnba'?'TS% is true shooting; BPM and VORP follow Basketball-Reference\'s BPM 2.0 method; BFS SVA is Shot Value Added for the season.':sp==='nfl'?'EPA/play: per dropback for QBs, per carry for RBs, per target for receivers. CPOE (completion % over expected) for QBs, target share for everyone else. BFS EPA-R: EPA Over Replacement. Havoc: BFS havoc plays (defenders).':'P/60: points per 60 minutes. SH% for skaters, SV% for goalies. BFS POR/82: Points Over Replacement per 82 games. GSAA: goals saved above average.'}</p></div>`:'';
 return `<section class="panel plx pfpast"><h3>Past seasons</h3>${fbar?`<div class="pffilt">${fbar}</div>`:''}<div class="pftabs" role="tablist">${tabs}</div>${panes}${hp}
  ${cats.length?`<details class="bexp"><summary>What the abbreviations mean</summary><p>${Object.entries(gl).map(([k,v])=>`<b>${E(k)}</b>: ${E(v)}`).join(' · ')}</p></details>`:''}<p class="bmut">Every season of his career${filt.some(f=>f.name==='league')?' (pick the league above for college years)':''}, newest first, from ESPN. A season with two rows is one where he changed teams. Seasons are named by the year they end in leagues that span two years.</p></section>`}
function wirePast(sp,id,A){const box=document.getElementById('pfpast');if(!box||box.dataset.w)return;box.dataset.w=1;
 box.addEventListener('click',async e=>{const t=e.target.closest('[data-pft]');if(t){box.querySelectorAll('[data-pft]').forEach(b=>b.classList.toggle('on',b===t));box.querySelectorAll('[data-pfp]').forEach(p=>p.hidden=p.dataset.pfp!==t.dataset.pft);return}
  const f=e.target.closest('[data-pfq]');if(f){const cur=new URLSearchParams(box.dataset.q||'');const [k,v]=f.dataset.pfq.split('=');cur.set(k,v);box.dataset.q=cur.toString();box.style.opacity=.5;const h=await pastSeasons(sp,id,box.dataset.q,A);box.style.opacity='';if(h)box.innerHTML=h;else f.closest('.pffilt').insertAdjacentHTML('beforeend','<small class="bmut"> No stats for that choice.</small>')}})}

// ---------------------------------------------------------------- the profile card
B.showProfile=async(sp,id)=>{if(!SP[sp]||!SP[sp].e){B.ov('<div class="panel">No profile for this player.</div>','team');return}
 B.ov('<div class="bload">Loading the player…</div>','team');
 const ADS=['nba','wnba','nfl','nhl'].includes(sp);
 const [a0,ov,D,L,fh,AD,PR]=await Promise.all([J(API(sp,id)),J(API(sp,id,'/overview')),SP[sp].team?B.data(sp):null,B.data('leaders'),fantasyHref(sp,id),ADS?B.data('adv_'+sp):null,B.prankOf(sp,id)]);
 const a=a0&&a0.athlete;if(!a){const again=`<button class="ghost" type="button" onclick="BFS.showProfile('${E(sp)}','${E(id)}')">Try again</button>`;B.ov(PR&&B.prankCard?B.prankCard(sp,PR,D,again):`<div class="panel">ESPN did not return this player's page right now. ${again}</div>`,'team');return}
 const t=a.team||{},tk=teamKey(sp,t),T=D&&D.teams&&tk&&D.teams[tk],col=T&&T.c?'#'+T.c:t.color?'#'+t.color:'';
 const inj=(a.injuries||[])[0],st=a.status&&a.status.type!=='active'?a.status.name:'';
 const bio=[a.age?`Age ${a.age}`:'',a.displayHeight,a.displayWeight,a.displayBirthPlace?`Born ${a.displayBirthPlace}`:'',a.citizenship&&!a.displayBirthPlace?a.citizenship:'',a.college&&a.college.name?`College: ${a.college.name}`:'',a.displayDraft?`Draft: ${a.displayDraft}`:'',a.displayExperience,a.hand&&a.hand.displayValue&&sp==='nhl'?`Shoots ${a.hand.displayValue.toLowerCase()}`:''].filter(Boolean);
 // where BFS and ESPN rank the player
 const chips=[];if(PR){const p=PR.p,g=PR.J.groups.find(x=>x.k===p.g)||{};chips.push(`<a class="pfchip aw" href="#s/${sp}/pr">${p.rk?`BFS rank: No. ${p.rk} in the league, `:'BFS rank: '}No. ${p.rp} of the ${E((g.n||p.g).toLowerCase())}</a>`)}const X=L&&L.sports&&L.sports[sp];const gs=sp==='nfl'?nflByEid(id):null;
 (X&&X.awards||[]).forEach(w=>(w.rows||[]).forEach((r,i)=>{if(String(r.id)===String(id)||(gs&&String(r.id)===gs))chips.push(`<a class="pfchip aw" href="#s/${sp}/leaders">${w.k==='best'?`No. ${r.place} ${E(r.grp)} season since ${r.since}`:`No. ${i+1} in the ${E(w.n.replace(/ (ladder|race)$/,''))} race`}</a>`)}));
 (X&&X.cats||[]).forEach(c=>(c.rows||[]).forEach((r,i)=>{if(String(r.id)===String(id)&&chips.length<8&&!/^rating$/i.test(c.n||''))chips.push(`<a class="pfchip" href="#s/${sp}/leaders">${i+1}${['st','nd','rd'][i]||'th'} in ${E(SP[sp].s||SP[sp].n)} ${E(c.n)}</a>`)}));
 const ss=(a.statsSummary&&a.statsSummary.statistics)||[];
 const tiles=ss.map(s=>`<div><small>${E(s.displayName||s.name)}</small><b>${E(s.displayValue)}</b>${s.rankDisplayValue?`<small>${E(s.rankDisplayValue)} in the ${E(SP[sp].s||SP[sp].n)}</small>`:''}</div>`).join('');
 const S=ov&&ov.statistics,lab=(S&&S.labels)||[],dn=(S&&S.displayNames)||[];
 const splits=S&&(S.splits||[]).length?`<section class="panel plx"><h3>Season, recent and career</h3><div class="btw"><table class="bxt"><thead><tr><th></th>${lab.map((l,i)=>`<th title="${E(dn[i]||'')}">${E(l)}</th>`).join('')}</tr></thead><tbody>${S.splits.map(r=>`<tr><td><b>${E(r.displayName)}</b></td>${(r.stats||[]).map(v=>`<td>${E(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  ${dn.length?`<details class="bexp"><summary>What the abbreviations mean</summary><p>${lab.map((l,i)=>dn[i]?`<b>${E(l)}</b>: ${E(dn[i])}`:'').filter(Boolean).join(' · ')}</p>${S.splits.some(r=>/projected/i.test(r.displayName))?'<p><b>Projected</b> is ESPN\'s full-season pace: what the player finishes with if the rest of the season goes like this one so far.</p>':''}</details>`:''}</section>`:'';
 const aw=(ov&&ov.awards||[]).filter(x=>x.name);const honors=aw.length?`<section class="panel plx"><h3>Honors</h3><div class="pfhon">${aw.slice(0,12).map(x=>`<span>${E(x.name)}<small>${E(x.displayCount||'')}${(x.seasons||[]).length?' · '+E(x.seasons.slice(0,4).join(', ')):''}</small></span>`).join('')}</div><p class="bmut">Seasons are named by the year they end (2026 = the 2025-26 season in leagues that span two years).</p></section>`:'';
 const rw=ov&&ov.rotowire&&ov.rotowire.headline?`<p class="pfnote"><b>Latest:</b> ${E(ov.rotowire.headline)} <small class="bmut">RotoWire via ESPN${ov.rotowire.published?` · ${E(ago(ov.rotowire.published))}`:''}</small></p>`:'';
 const news=(ov&&ov.news||[]).filter(n=>n.headline&&n.links&&n.links.web&&n.links.web.href).slice(0,4);
 const nh=rw||news.length?`<section class="panel plx"><h3>News</h3>${rw}${news.length?`<ul class="pfnews">${news.map(n=>`<li><a href="${E(n.links.web.href)}" target="_blank" rel="noopener">${E(n.headline)}</a> <small class="bmut">ESPN · ${E(ago(n.published))}</small></li>`).join('')}</ul>`:''}</section>`:'';
 const hs=(a.headshot&&a.headshot.href)||`https://a.espncdn.com/i/headshots/${SP[sp].hs||'nba'}/players/full/${encodeURIComponent(id)}.png`;
 const what=`${a.displayName}`;
 B.ov(`<div class="pfh" style="${col?`--tc:${E(col)}`:''}"><span class="bface pfface"><img src="${E(hs)}" alt="" onerror="this.remove()"><i>${E((a.displayName||'?').split(' ').map(x=>x[0]).slice(0,2).join(''))}</i></span>
  <div class="pfhm"><div class="bsp">${E(SP[sp].n)} · Player profile</div><h2>${E(a.displayName)}</h2><div class="bmut">${tk&&T?`<a href="#team/${sp}/${E(tk)}">${E(t.displayName||T.n)}</a>`:E(t.displayName||'')}${a.position?` · ${E(a.position.displayName||a.position.abbreviation)}`:''}${a.displayJersey?` · ${E(a.displayJersey)}`:''}${st?` · <b class="bxl">${E(st)}</b>`:''}${inj&&inj.status?` · <b class="bxl">${E(inj.status)}</b>`:''}</div>
  <div class="pfacts">${star('p',`${sp}:${id}`,what)}${fh?`<a class="btn" href="${fh}">Fantasy card →</a>`:''}</div></div></div>
  ${bio.length?`<p class="pfbio">${bio.map(E).join(' · ')}</p>`:''}${chips.length?`<div class="pfchips">${chips.join('')}</div>`:''}
  ${tiles?`<section class="panel plx"><h3>This season</h3><div class="bstat pfst">${tiles}</div>${ss.some(s=>s.rankDisplayValue)?`<p class="bmut">The small rank under each number is where the player stands in the whole league, from ESPN.</p>`:''}</section>`:''}
  ${T?`<section class="panel plx pfteam"><a href="#team/${sp}/${E(tk)}">${B.logo(T.logo,T.ab)}<span><b>${E(T.n)}</b><small>${E(T.rec||'')} · BFS Power ${BFSC.sgn(T.P)} (No. ${T.rk})</small></span></a><p class="bmut">BFS Power: how many ${E(D.unit||'points')} better or worse than an average team the ${E(T.s||T.n)} are on a neutral field.</p></section>`:''}
  ${ADS?advBlock(sp,AD,id):SP[sp].soc?socAdv(S):''}<div id="pfmlb"></div>${splits}<div id="pfpast"></div><div id="pfglog"></div>${honors}${nh}
  <p class="bmut">Profile, stats, game log and news: ESPN. Team ratings and award races: BFS.</p>`,'team');
 const [gl,ps]=await Promise.all([gameLog(sp,id,false),pastSeasons(sp,id,'',AD)]);const el=document.getElementById('pfglog');if(el&&gl)el.innerHTML=gl;
 const pe=document.getElementById('pfpast');if(pe&&ps){pe.outerHTML=`<div id="pfpast">${ps}</div>`;wirePast(sp,id,AD)}
 if(sp==='mlb'){const j=await J(API(sp,id,'/stats'));const m=mlbAdv(j);const me=document.getElementById('pfmlb');if(me&&m)me.innerHTML=m;
  if(!m){const jp=await J(API(sp,id,'/stats?category=pitching'));const m2=mlbAdv(jp);if(me&&m2)me.innerHTML=m2}}};

// ---------------------------------------------------------------- the fantasy card (NBA, NHL, MLB)
const T0=Date.UTC(2000,0,1)/864e5,nowT=()=>Date.now()/864e5-T0;
B.showPlayer=async(sport,id)=>{const [F,D]=await Promise.all([B.data(sport+'_fantasy'),B.data(sport)]);const p=F&&F.players.find(x=>String(x.id)===String(id));
 if(!p){B.ov(`<div class="panel">This player is not in BFS's ${E(SP[sport]?SP[sport].n:'')} fantasy pool. <a href="#p/${E(sport)}/${E(id)}">Open his profile →</a></div>`,'team');return}
 const T=(D&&D.teams)||{},tid=String(p.tid||''),tm=T[tid]||{},inS=F.mode==='in',M=F.model||{};
 // the week ahead: games in the next 7 days and the defenses faced (the same rule as Start / Sit)
 const t0=nowT(),R=((D&&D.rest)||[]).filter(([t,h,a,post])=>!post&&t>=t0-.2&&(h===tid||a===tid)).sort((x,y)=>x[0]-y[0]);
 const wk=R.filter(r=>r[0]<=t0+7).length,wkp=(p.fp||0)*wk;
 const defs=Object.values(T).map(t=>t.def).filter(v=>v!=null),dm=defs.reduce((a,b)=>a+b,0)/(defs.length||1),dsd=Math.sqrt(defs.reduce((a,b)=>a+(b-dm)**2,0)/(defs.length||1))||1;
 const road=R.slice(0,10).map(([t,h,a])=>{const home=h===tid,o=T[home?a:h]||{},q=o.def==null?0:(o.def-dm)/dsd,tag=q>=.75?'tough':q<=-.75?'soft':'avg';
  return `<a class="${tag}" href="#team/${sport}/${E(home?a:h)}"><small>${E(new Date((t+T0)*864e5).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}))}</small><b>${home?'vs':'@'} ${E(o.ab||'')}</b><em>${tag==='tough'?'Tough D':tag==='soft'?'Soft D':'Average D'}</em></a>`}).join('');
 const tr=p.fp_l15!=null&&p.fp_s!=null?p.fp_l15-p.fp_s:null,big=sport==='nba'?3:.5;
 const tile=(l,v,s,cls='')=>`<div class="${cls}"><small>${E(l)}</small><b>${v}</b>${s?`<small>${s}</small>`:''}</div>`;
 const tiles=[tile('BFS value',p.rk_p?`#${p.rk_p}`:'–',`in points leagues${p.rk_c?` · #${p.rk_c} in categories`:''}`),
  tile(inS?'Projection':'Projected',fmt(p.fp,1),inS?'fantasy points a game, rest of season':'fantasy points a game'),
  inS?tile('This week',wk?fmt(wkp,0):'–',`${wk} game${wk===1?'':'s'} in the next 7 days`):'',
  inS?tile('Season',fmt(p.fp_s,1),`${p.gp||0} games played`):'',
  inS&&p.fp_l15!=null?tile('Last 15 days',fmt(p.fp_l15,1),tr==null?'':tr>=big?'hot: above his season':tr<=-big?'cold: below his season':'in line with his season',tr==null?'':tr>=big?'up':tr<=-big?'down':''):'',
  inS&&p.fp_e!=null?tile('ESPN projection',fmt(p.fp_e,1),'per game'):'',
  p.ros!=null?tile('Rest of season',fmt(p.ros,0),'total points projected'):'',
  p.own!=null?tile('Rostered',Math.round(p.own)+'%','of ESPN leagues'):'',p.adp!=null?tile('ADP',fmt(p.adp,1),'average draft pick'):''].filter(Boolean).join('');
 // why the projection is what it is: BFS's tested blend, worked through with this player's numbers when they reproduce it exactly
 let why='';if(inS&&M.k!=null&&M.r!=null&&p.gp&&p.fp_s!=null){const n=p.gp,k=M.k,r=M.r,e=p.fp_e,l=p.fp_l15;
  const est=e!=null&&l!=null?(1-r)*(n*p.fp_s+k*e)/(n+k)+r*l:null;
  why=`<section class="panel plx"><h3>Why ${fmt(p.fp,1)} a game</h3><p>BFS blends three numbers, with weights found by testing on past seasons (${M.players_tested?`${M.players_tested.toLocaleString()} player-seasons`:'past seasons'}): this season's average, ESPN's projection, and the last 15 days.</p>
   ${est!=null&&Math.abs(est-p.fp)<.06?`<ol class="pfwhy"><li>Season (${fmt(p.fp_s,1)} over ${n} games) and ESPN's projection (${fmt(e,1)}) are mixed by games played: the season counts as ${n} games, ESPN's number as ${fmt(k,1)}. That gives <b>${fmt((n*p.fp_s+k*e)/(n+k),2)}</b>.</li>
   <li>The last 15 days (${fmt(l,1)}) get ${Math.round(r*100)}% of the final say, the mix above the other ${100-Math.round(r*100)}%: ${fmt(1-r,3)} × ${fmt((n*p.fp_s+k*e)/(n+k),2)} + ${fmt(r,3)} × ${fmt(l,1)} = <b>${fmt(est,2)}</b>.</li></ol>`:'<p>(For this player ESPN has no projection or the last 15 days are too few, so BFS uses last season or a cautious version of this season in its place.)</p>'}
   <p class="bmut">Why so little weight on the last 15 days? In the tests, hot and cold streaks mostly faded: ${M.rmse_test?`the blend missed by ${fmt(M.rmse_test.BFS,2)} points a game on average, against ${fmt(M.rmse_test['last 15 days'],2)} for the last 15 days alone and ${fmt(M.rmse_test['season so far'],2)} for the season alone.`:'recent form alone predicted worse than the blend.'}</p></section>`}
 // what stands out
 const N=[];if(tr!=null&&tr>=big)N.push(`Hot: ${fmt(p.fp_l15,1)} a game over the last 15 days, ${fmt(tr,1)} above his season. Expect some of that to fade.`);
 if(tr!=null&&tr<=-big)N.push(`Cold: ${fmt(p.fp_l15,1)} a game over the last 15 days, ${fmt(-tr,1)} below his season. Most cold spells end; check for an injury or a smaller role first.`);
 if(inS&&wk>=4)N.push(`${wk} games in the next 7 days: a volume week, good for weekly lineups.`);if(inS&&wk&&wk<=2)N.push(`Only ${wk} game${wk===1?'':'s'} in the next 7 days.`);
 if(p.own!=null&&p.own<50&&p.rk_p&&p.rk_p<=150)N.push(`Rostered in only ${Math.round(p.own)}% of ESPN leagues but No. ${p.rk_p} in BFS's points value: worth a look on waivers.`);
 if(p.adp!=null&&p.rk_p&&p.adp-p.rk_p>=25)N.push(`BFS values him well above where he was drafted (ADP ${Math.round(p.adp)}, BFS No. ${p.rk_p}).`);
 const zs=Object.entries(p.z||{}).filter(x=>x[1]!=null).sort((a,b)=>b[1]-a[1]);if(zs.length>2){N.push(`Category leagues: best in ${zs[0][0]} (${BFSC.sgn(zs[0][1],1)}), weakest in ${zs[zs.length-1][0]} (${BFSC.sgn(zs[zs.length-1][1],1)}).`)}
 if(p.inj)N.push(`Injury status: ${String(p.inj).replace(/_/g,' ').toLowerCase()}.`);
 const z=Object.entries(p.z||{}).filter(x=>x[1]!=null);
 const hs=`https://a.espncdn.com/i/headshots/${SP[sport].hs}/players/full/${E(p.id)}.png`;
 B.ov(`<div class="fch" style="--c1:#${E(tm.c||'334155')};--c2:#${E(tm.c2||'64748b')}"><span class="fchimg"><img src="${hs}" alt="" onerror="this.remove()"></span><div class="fchm"><div class="bsp">${E(SP[sport].n)} · Fantasy card</div><h2>${E(p.n)}</h2>
  <div>${p.tid?`<a href="#team/${sport}/${E(p.tid)}">${E(p.tm||'')}</a>`:E(p.tm||'')} · ${E((p.el&&p.el.length?p.el:[p.pos]).join(', '))}${p.inj?` · <b class="bxl">${E(String(p.inj).replace(/_/g,' ').toLowerCase())}</b>`:''}</div>
  <div class="pfacts">${star('p',`${sport}:${p.id}`,p.n)}<a class="btn" href="#p/${sport}/${E(p.id)}">Player profile →</a></div></div><div class="fchn"><b>${fmt(p.fp,1)}</b><small>BFS ${inS?'fantasy points a game':'projected points a game'}</small></div></div>
  <div class="bstat fctiles">${tiles}</div>${why}
  ${N.length?`<section class="panel plx"><h3>What stands out</h3><ul class="key">${N.map(x=>`<li>${E(x)}</li>`).join('')}</ul></section>`:''}
  ${road?`<section class="panel plx"><h3>Road ahead</h3><div class="plsch">${road}</div><p class="bmut">Each game is graded by the opponent's BFS defensive rating: tough or soft means at least 0.75 standard deviations better or worse than an average ${E(SP[sport].n)} defense, so expect a little less or a little more from him.</p></section>`:''}
  <div id="plglog"></div>
  ${z.length?`<section class="panel plx"><h3>Category value</h3>${BFSC.draw({type:'cbar',title:'Z-score in each category vs the average rostered player',rows:z.map(([k,v])=>({k,v})),d:1})}
   ${learn('How to read this chart',['Each bar is one stat category. A z-score counts how many standard deviations (the typical spread between players) he sits above or below the average rostered player: +1.0 is clearly better than average, −1.0 clearly worse, 0 exactly average.','Bars to the right help your team win that category; bars to the left hurt it. Percentages (FG%, FT%, SV%, AVG) are weighted by volume, so a great shooter on few shots counts for less.'])}</section>`:''}
  <p class="bmut">Points: ESPN's default ${E(SP[sport].n)} scoring. Stats: ESPN. <a href="#s/${sport}/fantasy">All ${E(SP[sport].n)} fantasy rankings →</a></p>`,'team');
 const gl=await gameLog(sport,p.id,true);const el=document.getElementById('plglog');if(el&&gl)el.innerHTML=gl};

// ---------------------------------------------------------------- routes and the NFL card's link to the profile
(()=>{const r0=B.route;B.route=h=>{const [k,a,b]=String(h||'').split('/');if(k==='p'&&SP[a]&&b){if(document.body.dataset.tab!=='hub')B.openHub(a,'news');try{history.replaceState(null,'','#'+h)}catch(e){}B.showProfile(a,b);return true}return r0(h)}})();
// the NFL fantasy card gets a "Player profile" link (its players carry their ESPN id)
new MutationObserver(()=>{const c=document.getElementById('pcard');if(!c||c.querySelector('.pfnfl'))return;const h=(location.hash.match(/^#players\/([^/]+)/)||[])[1];const p=h&&typeof PI!=='undefined'&&PI[h];
 if(p&&p.eid){const ph=c.querySelector('.phero');if(ph)ph.insertAdjacentHTML('afterend',`<p class="pfnfl"><a class="btn" href="#p/nfl/${E(p.eid)}">Player profile →</a> <span class="bmut">career, season splits, honors and news</span></p>`)}}).observe(document.body,{childList:true,subtree:true});
})();

/* BFS player power rankings (data/pr_<sport>.json, made by sports/pranks.py): where each player ranks in his league (1, 2, 3 ...), overall and by position,
   right now and this season alone, with sorting, filters and side-by-side comparison. Also: every stats table on the site sorts
   when you tap a column heading. */
(()=>{
const B=BFS,SP=B.SP,E=BFSC.esc,st=B.st,$=id=>document.getElementById(id);
const HAS=B.PRANKS=['nfl','nba','nhl','mlb','wnba','ncaaf','ncaam','epl'];
const Q=st.pr||(st.pr={}),q0=s=>Q[s]||(Q[s]={g:'',now:1,q:'',tm:'',sort:null,dir:-1,n:50,cmp:[]});
const img=(s,p)=>p.e&&SP[s].hs&&s!=='epl'?`https://a.espncdn.com/i/headshots/${SP[s].hs}/players/full/${p.e}.png`:'';
const face=(s,p)=>{const u=img(s,p);return `<span class="bface">${u?`<img src="${E(u)}" alt="" loading="lazy" onerror="this.remove()">`:''}<i>${E(p.n.split(' ').map(x=>x[0]).join('').slice(0,2))}</i></span>`};
const link=(s,p,h)=>p.e&&s!=='epl'?`<a href="#p/${s}/${E(p.e)}">${h}</a>`:h;
const fmtv=(v,c)=>v==null?'–':typeof v==='string'?E(v):c.d===3?(v<1&&v>=0?v.toFixed(3).slice(1):v.toFixed(3)):(+v).toFixed(c.d);
const tier=n=>n<=10?'t1':n<=50?'t2':n<=100?'t3':'t4';
const LOW=/^(int|bp|mt|xwa|xer|ga|sv0)$/;      // columns where lower is better: the first tap shows the lowest
const one=(J,g)=>(J.groups.find(x=>x.k===g)||{}).n||g;
const side=(J,g)=>J.sides&&J.sides[g];
const inG=(J,p,g)=>!g||p.g===g||(side(J,g)||[]).includes(p.g);
function cols(J,g,L){const gs=new Set(g?(side(J,g)||[g]):J.groups.filter(x=>x.ov).map(x=>x.k));
 return J.cols.map((c,i)=>({...c,i})).filter(c=>{if(!g&&c.g&&!side(J,c.g))return false;
  if(c.g){const ok=side(J,c.g)||c.g.split(',').flatMap(x=>x.length>1&&!J.groups.some(y=>y.k===x)?x.split(''):[x]);if(![...gs].some(x=>ok.includes(x)))return false}
  return L.some(p=>p.st[c.i]!=null)})}
const SEAS=(s,y)=>['nba','nhl','ncaam','epl'].includes(s)?`${y-1}-${String(y).slice(2)}`:String(y);
const ORDER={
 nfl:'Positions are hard to compare, so two things decide the order: how far a player stands above the regulars at his own position, and what the position is worth (from what teams pay the best at it; quarterbacks are worth most). The second counts half as much as it would by price alone.',
 ncaaf:'Players are compared by how far they stand above the regulars at their position, counted by how much that has said about the NFL draft, with the mix of positions the first round of the draft has.',
 mlb:'Hitters and pitchers are on one scale: runs above a replacement player over a season, so playing time counts. A player who both hits and pitches gets both added up.',
 nhl:'Skaters are ordered by goals above a replacement over a season, compared with the regulars at their position, so ice time counts. Goalies are placed by how well they stop shots.',
 epl:'Players are compared by how far they stand above the regulars at their own position.'};
const WHY={
 nba:J=>`<p>Two kinds of evidence go in. <b>The box score</b> (a statistical plus/minus and Box Plus/Minus: scoring, efficiency, rebounds, passing, steals, blocks) and <b>the scoreboard</b> (RAPM: how many points better his team is with him on the floor, after accounting for the other nine players). The mix was chosen on 2012–2019 seasons and tested on 2020–2026: adding up each team's players, rated only from earlier seasons, called that team's point margin with a correlation of 0.79, against 0.53 for simply assuming every team repeats its last season.</p>`,
 wnba:J=>`<p><b>Box Plus/Minus</b>: scoring, efficiency, rebounds, passing, steals and blocks turned into points per 100 possessions. On/off data was tested too; with a 40-odd game season it added nothing, so it is out. Teams added up from their players' earlier seasons matched the real point margins of 2021–2026 with a correlation of 0.81.</p>`,
 ncaam:J=>`<p><b>Box Plus/Minus</b>, measured from the average at each position (college box scores flatter big men), plus <b>how strong his team is</b> and <b>how much his coach plays him</b>. Tested on 2022–2026: rosters rated only from earlier seasons matched the teams' real strength with a correlation of 0.87. The list shows the top ${J.players.length}. Freshmen start from an average newcomer and earn their rating as they play.</p>`,
 nhl:J=>`<p>For skaters, every five-on-five shift of the season goes into one calculation that separates each player from his teammates and opponents. It gives an <b>attack</b> number (expected goals his team creates because of him) and a <b>defense</b> number (expected goals he prevents). <b>Finishing</b>, first assists and power-play scoring are added. Teams built from their skaters' earlier seasons matched the goal difference of 2022–2026 with a correlation of 0.66, against 0.61 for repeating last season. <b>Goalies</b> are rated on goals saved above what an average goalie would allow on the same shots. That number moves a lot from year to year for everyone, so goalies stay closer to the middle. Ice time counts for skaters: with it the list sits closer to ten years of Hart Trophy votes.</p>`,
 mlb:J=>`<p><b>Hitters</b>: what they did (weighted on-base average) and what their contact, walks and strikeouts were worth (expected wOBA), both adjusted for the ballparks they hit in, plus runs saved in the field and by pitch framing, and how demanding their position is. <b>Pitchers</b>: strikeouts, home runs and the quality of contact they allow. Relievers are held to a slightly higher bar, because facing hitters only once a game is easier. The order counts playing time as well. Compared with ranking by rate alone, that called the next season's value better in seven of seven seasons, and Cy Young voters' picks moved from about 12th on the list to about 5th.</p>`,
 nfl:J=>`<p>Every position gets its own mix of three things: <b>what he produces</b> per game and per snap (passing and running value for quarterbacks; yards, first downs and broken tackles for runners and receivers; sacks, hits, tackles, coverage and passes defended for defenders), <b>how much of the game his coaches keep him on the field</b>, and <b>how good the offense or defense is with him out there</b>. For quarterbacks, running backs, receivers, interior linemen and linebackers there is a fourth: his <b>hidden impact</b>, what happens to everybody else because he is on the field. Every pass and run of the last two seasons and this one is looked at with the players who were out there, everybody's own numbers are taken out, and what's left is shared among them. That is where the double teams a receiver draws, the blockers a tackle takes on or the defender who has to wait for a running quarterback show up. It's a small part of the rating, because it's small next to what a player does himself. At the other positions it was tested and didn't make the order better, so there it's only shown (IMPACT). Quarterbacks also get credit for decisions: few throws a defender should have caught, few sacks of their own making. Big tackle and sack totals on a poor defense count for less than they used to.</p><p>The mixes were checked against what teams paid the same players next: every veteran contract signed from 2020 to 2026, each year judged without using it. The table shows how closely each position's order matched the pay (age accounted for), next to BFS's older formula, which looked at box scores alone.</p><p><b>What free data can't see:</b> offensive linemen. Their hidden impact counts in BFS's game chances, but a ranking made from it put too many good tackles behind men who simply never missed a snap, so BFS doesn't publish one. Linebackers are the hardest to judge from open data, so they are held closest to the middle. Kickers are ranked only against each other.</p>`,
 ncaaf:J=>`<p><b>Offense</b>: expected points added, adjusted for each defense faced, plus yards. <b>Defense</b>: sacks, tackles for loss, passes defended, interceptions, hurries and tackles per game, adjusted for the offenses faced and for how strong the player's own team is (players who transferred to stronger teams put up smaller numbers, and BFS measured by how much). For everyone but quarterbacks the strength of his team counts too: it picked out the players of seven NFL drafts better. Top 120 at each position. Offensive linemen have no individual numbers to rank.</p>`,
 epl:J=>`<p>Everything per 90 minutes: the Premier League's <b>bonus points score</b> (about 30 kinds of tracked actions, good and bad), <b>expected goals and assists</b>, and for goalkeepers the goals they prevented. A player with few minutes is held toward what players at his fantasy-game price usually do, which predicted the next season better than the average of his position did. Only four seasons of this data exist, so the test is small. The other soccer leagues have no open player data this detailed, so BFS doesn't rank their players.</p>`};
const TESTP=(s,J)=>{const T=J.test&&J.test.pos,pay=J.test&&J.test.kind==='pay';if(!T||T.ALL)return '';const N={BAT:'Hitters',PIT:'Pitchers'},L=Object.entries(T).filter(([g])=>!pay||g!=='K');
 return `<div class="btw"><table class="bxt"><thead><tr><th>Position</th><th>BFS</th><th>${pay?'Box scores alone':"Last season's numbers alone"}</th><th class="hm">${pay?'Contracts':'Player-seasons'}</th></tr></thead><tbody>${L.map(([g,t])=>`<tr><td>${E(N[g]||one(J,g))}</td><td><b>${t.r==null?'none':t.r.toFixed(2)}</b></td><td>${t.last==null?'–':t.last.toFixed(2)}</td><td class="hm">${t.n.toLocaleString()}</td></tr>`).join('')}</tbody></table></div><p class="bmut">${pay?`How well the order matched the contracts signed in ${(L[0][1].seasons||[]).join(' to ')} (1 = the same order, 0 = no relation).`:`Correlation with what players then did in ${(L[0][1].seasons||[]).join(' to ')}, seasons the settings were not chosen on (1 = perfect, 0 = no better than guessing). One season is noisy, so even a perfect ranking would not reach 1.`}</p>`};
function how(s,J){return `<details class="panel bexp"><summary><b>How these rankings work, and how accurate they are</b></summary>
 <p><b>What it measures:</b> how good a player is, not his contract, fantasy points or trade value. <b>Right now</b> uses this season in full and earlier seasons with less weight, and pulls players with little playing time toward an ordinary part-timer. An injured star keeps his place and is marked. <b>This season</b> uses ${E(SEAS(s,J.season))} alone.</p>
 <p><b>The list:</b> 1 is the best player in the league. ${ORDER[s]||'Every position is on one scale, so players are compared directly.'}</p>
 ${WHY[s]?WHY[s](J):''}${TESTP(s,J)}</details>`}
const RB=(n,t)=>n==null?'<span class="prv t0">–</span>':`<span class="prv ${tier(n)}"${t?` title="${E(t)}"`:''}>${n}</span>`;
function cmpBox(s,J,C){if(!C.length)return '';if(C.length===1)return `<div class="panel prcmp"><p class="bmut">${E(C[0].n)} is picked. Tick one more player to compare them side by side (up to four).</p></div>`;
 const cs=J.cols.map((c,i)=>({...c,i})).filter(c=>C.filter(p=>p.st[c.i]!=null).length>1);
 const row=(lab,vs,f,low,tip)=>{const n=vs.filter(v=>typeof v==='number');const b=n.length>1?(low?Math.min(...n):Math.max(...n)):null;return `<tr><td title="${E(tip||'')}">${E(lab)}</td>${vs.map(v=>`<td class="${v===b&&n.some(x=>x!==b)?'prb':''}">${f(v)}</td>`).join('')}</tr>`};
 return `<div class="panel prcmp"><div class="bsech"><h3>Side by side</h3><button class="ghost" type="button" data-prx="clear">Clear</button></div><div class="btw"><table class="bxt" data-nosort><thead><tr><th></th>${C.map(p=>`<th>${face(s,p)}<b>${link(s,p,E(p.n))}</b><small>${E([p.t,p.p||p.g].filter(Boolean).join(' · '))}</small><button class="prrm" type="button" data-prc="${E(p.i)}" aria-label="Remove ${E(p.n)}">×</button></th>`).join('')}</tr></thead><tbody>
 ${row('Rank right now',C.map(p=>p.rk),v=>RB(v),1)}${row('Rank this season alone',C.map(p=>p.rks),v=>RB(v),1)}${row('At his position',C.map(p=>p.rp),v=>v==null?'–':v,1)}${row('At his position, this season',C.map(p=>p.rps),v=>v==null?'–':v,1)}
 ${cs.map(c=>row(c.n,C.map(p=>p.st[c.i]),v=>fmtv(v,c),LOW.test(c.k),c.t)).join('')}</tbody></table></div></div>`}
B.render.pr=async sport=>{
 if(sport==='all'){const Js=await Promise.all(HAS.map(s=>B.data('pr_'+s)));
  return `<div class="bday"><h2>Player Power Rankings</h2><span class="bmut">The best player in every sport right now</span></div><div class="bgrid2">${HAS.map((s,i)=>{const J=Js[i];if(!J)return '';return `<div class="panel"><h3><a href="#s/${s}/pr">${E(SP[s].n)}</a></h3><ol class="bmini prmini">${J.players.filter(p=>p.rk).slice(0,10).map(p=>`<li>${p.e&&s!=='epl'?`<a href="#p/${s}/${E(p.e)}">`:`<a href="#s/${s}/pr">`}${face(s,p)}<span>${E(p.n)} <small>${E([p.t,p.p||p.g].filter(Boolean).join(' · '))}</small></span></a></li>`).join('')}</ol><a class="bmore" href="#s/${s}/pr">Full list and every position →</a></div>`}).join('')}</div>`}
 const J=await B.data('pr_'+sport);if(!J)return `<div class="panel">BFS has no player rankings for the ${E(SP[sport].n)}${HAS.includes(sport)?' right now. They come back with the next data update.':': there is no open player data good enough to rank them fairly.'}</div>`;
 const D=await B.data(sport),T=(D&&D.teams)||{},S=q0(sport),R=S.now;
 let L=J.players.filter(p=>S.g?inG(J,p,S.g):p.rk);if(!R)L=L.filter(p=>p.s!=null);
 const rank=p=>S.g&&!side(J,S.g)?(R?p.rp:p.rps):(R?p.rk:p.rks);
 const base=(a,b)=>(rank(a)||1e9)-(rank(b)||1e9)||(R?b.o-a.o:b.s-a.s);L=L.slice().sort(base);const pos=new Map(L.map((p,i)=>[p.i+p.g,i+1]));
 const C=cols(J,S.g,L),tms=[...new Set(L.map(p=>p.t).filter(Boolean))].sort(),qq=S.q.toLowerCase();
 if(S.tm)L=L.filter(p=>p.t===S.tm);if(qq)L=L.filter(p=>p.n.toLowerCase().includes(qq)||(p.t||'').toLowerCase()===qq||(p.ti&&T[p.ti]&&(T[p.ti].n||'').toLowerCase().includes(qq)));
 if(S.sort!=null){const c=J.cols.findIndex(c=>c.k===S.sort),get=S.sort==='rk'?p=>p.rk:S.sort==='rks'?p=>p.rks:S.sort==='rp'?p=>R?p.rp:p.rps:S.sort==='age'?p=>p.age:p=>p.st[c];L=L.slice().sort((a,b)=>{const x=get(a),y=get(b);return x==null&&y==null?0:x==null?1:y==null?-1:(x-y)*S.dir||base(a,b)})}
 const N=L.length,V=L.slice(0,S.n),cmp=S.cmp.map(i=>J.players.find(p=>p.i===i)).filter(Boolean);
 const th=(k,n,t,cl)=>`<th class="${cl||''}${S.sort===k?' prs':''}" aria-sort="${S.sort===k?(S.dir<0?'descending':'ascending'):'none'}"><button type="button" data-prs="${k}" title="${E(t||'')}">${E(n)}${S.sort===k?(S.dir<0?' ▾':' ▴'):''}</button></th>`;
 const gs=J.groups.slice(),sides=J.sides?[['BAT','Hitters'],['PIT','Pitchers']]:[];
 const best=S.g||S.q||S.tm||S.sort?'':`<div class="prbest">${J.groups.filter(x=>x.ov).map(x=>{const p=J.players.filter(p=>p.g===x.k&&(R?p.rp:p.rps)===1)[0];return p?`<button type="button" class="prb1" data-prg="${E(x.k)}">${face(sport,p)}<span><small>${E(x.n)}</small><b>${E(p.n)}</b></span>${RB(R?p.rk:p.rks,'Rank among all players')}</button>`:''}).join('')}</div>`;
 const body=V.map(p=>{const t=T[p.ti]||{},on=S.cmp.includes(p.i);
  return `<tr${on?' class="bxme"':''}><td class="bxr">${pos.get(p.i+p.g)}</td><td class="prp"><div>${face(sport,p)}<span><b>${link(sport,p,E(p.n))}</b><small>${p.ti?`<a href="#team/${sport}/${E(p.ti)}">${B.logo(t.logo,p.t)}${E(p.t)}</a>`:E(p.t)}${p.t?' · ':''}${E(p.p||p.g)}${p.out?` · <b class="bxl">${E(p.out)}</b>`:''}</small></span></div></td><td>${S.g&&!side(J,S.g)?RB(R?p.rk:p.rks):`<span class="prn">${E(p.g)} ${(R?p.rp:p.rps)||'–'}</span>`}</td><td>${RB(R?p.rks:p.rk)}</td>${C.map(c=>`<td>${fmtv(p.st[c.i],c)}</td>`).join('')}<td><label class="prck"><input type="checkbox" data-prc="${E(p.i)}"${on?' checked':''} aria-label="Compare ${E(p.n)}"></label></td></tr>`}).join('');
 return `<div class="bday"><h2>${E(SP[sport].s||SP[sport].n)} Player Power Rankings</h2><span class="bmut">Updated ${E(ago(J.at))}</span></div>
 <p class="bmut prlead">Where every player ranks in the league, 1, 2, 3 and down. How good he is, not what he is paid or worth in a trade. ${R?'Right now: this season counts most, past seasons count less.':`${E(SEAS(sport,J.season))} alone.`} Tap any column to sort by it.</p>
 ${how(sport,J)}${best}
 <div class="prbar"><div class="pills"><button type="button" class="${R?'on':''}" data-prn="1">Right now</button><button type="button" class="${R?'':'on'}" data-prn="0">This season</button></div>
 <div class="pills prpos"><button type="button" class="${S.g?'':'on'}" data-prg="">Overall</button>${sides.map(x=>`<button type="button" class="${S.g===x[0]?'on':''}" data-prg="${x[0]}">${x[1]}</button>`).join('')}${gs.map(x=>`<button type="button" class="${S.g===x.k?'on':''}" data-prg="${E(x.k)}" title="${E(x.n)}">${E(x.k)}</button>`).join('')}</div></div>
 <div class="bfilt"><input id="prq" class="find" type="search" placeholder="Find a player or team" autocomplete="off" value="${E(S.q)}" aria-label="Find a player or team"><select id="prt" aria-label="Team"><option value="">All teams</option>${tms.map(t=>`<option${t===S.tm?' selected':''}>${E(t)}</option>`).join('')}</select>${S.sort||S.q||S.tm||S.g?'<button class="ghost" type="button" data-prx="reset">Reset</button>':''}<span class="bmut">${N.toLocaleString()} player${N===1?'':'s'}${S.g?` · ${E(S.g==='BAT'?'hitters':S.g==='PIT'?'pitchers':one(J,S.g).toLowerCase())}`:''}</span></div>
 ${cmpBox(sport,J,cmp)}
 ${N?`<div class="bxtools"><button type="button" class="ghost" data-csv="${E(sport)}-player-rankings">Download the players shown</button></div><div class="btw prw"><table class="bxt prt" data-nosort><thead><tr><th>Rk</th><th>Player</th>${S.g&&!side(J,S.g)?th(R?'rk':'rks','Overall','Rank among all the players in the league'):th('rp','Position','Rank at his own position')}${th(R?'rks':'rk',R?'This season':'Right now',R?'Overall rank on this season alone':'Overall rank right now, past seasons included')}${C.map(c=>th(c.k,c.n,c.t)).join('')}<th title="Tick two or more players to compare them">Compare</th></tr></thead><tbody>${body}</tbody></table></div>`:'<div class="panel">No player matches that.</div>'}
 ${N>S.n?`<button class="ghost prmore" type="button" data-prx="more">Show ${Math.min(100,N-S.n)} more</button>`:''}
 <details class="bexp"><summary>What the columns mean</summary><p>${C.map(c=>`<b>${E(c.n)}</b>: ${E(c.t)}`).join(' · ')}</p></details>`};
const ago=iso=>{const m=(Date.now()-new Date(iso))/6e4;return m<60?Math.max(1,Math.round(m))+' min ago':m<2880?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'};
async function redraw(focus){const s=st.sport,w=document.querySelector('#hubbody .prw'),x=w?w.scrollLeft:0;const h=await B.render.pr(s);if(st.view!=='pr'||st.sport!==s)return;const p=document.querySelectorAll('#hubbody details.bexp'),op=[...p].map(d=>d.open);$('hubbody').innerHTML=h;document.querySelectorAll('#hubbody details.bexp').forEach((d,i)=>{if(op[i])d.open=true});
 const w2=document.querySelector('#hubbody .prw');if(w2)w2.scrollLeft=x;if(focus){const j=$('prq');if(j){j.focus();j.setSelectionRange(j.value.length,j.value.length)}}}
let qt;document.addEventListener('input',e=>{if(e.target.id==='prq'){const S=q0(st.sport);S.q=e.target.value.trim();S.n=50;clearTimeout(qt);qt=setTimeout(()=>redraw(true),220)}});
document.addEventListener('change',e=>{const t=e.target;if(t.id==='prt'){const S=q0(st.sport);S.tm=t.value;S.n=50;redraw()}
 else if(t.dataset&&t.dataset.prc){const S=q0(st.sport),i=t.dataset.prc;if(t.checked){S.cmp=S.cmp.filter(x=>x!==i).concat(i).slice(-4)}else S.cmp=S.cmp.filter(x=>x!==i);redraw()}});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#hubbody [data-prs],#hubbody [data-prg],#hubbody [data-prn],#hubbody [data-prx],#hubbody button[data-prc]');if(!b)return;const S=q0(st.sport),d=b.dataset;
 if(d.prs!=null){if(S.sort===d.prs)S.dir=-S.dir;else{S.sort=d.prs;S.dir=LOW.test(d.prs)||/^r(k|ks|p)$/.test(d.prs)?1:-1}S.n=50}
 else if(d.prg!=null){S.g=d.prg;S.sort=null;S.tm='';S.n=50}
 else if(d.prn!=null){S.now=+d.prn;S.sort=null;S.n=50}
 else if(d.prc)S.cmp=S.cmp.filter(x=>x!==d.prc);
 else if(d.prx==='clear')S.cmp=[];else if(d.prx==='more')S.n+=100;else if(d.prx==='reset')Object.assign(S,{g:'',q:'',tm:'',sort:null,n:50});
 redraw()});
/* his page from BFS's own numbers alone, for when ESPN does not answer */
B.prankCard=(s,{J,p},D,again)=>{const T=D&&D.teams&&D.teams[p.ti]||{},g=J.groups.find(x=>x.k===p.g)||{},C=J.cols.map((c,i)=>({...c,i})).filter(c=>p.st[c.i]!=null);
 return `<div class="prcard" style="--tc:${T.c?'#'+String(T.c).replace('#',''):'var(--acc)'}"><header>${face(s,p)}<span><h2>${E(p.n)}</h2><small>${p.ti?`<a href="#team/${s}/${E(p.ti)}">${B.logo(T.logo,p.t)}${E(T.n||p.t)}</a>`:E(p.t||'')} · ${E(p.p||p.g)}${p.age?` · Age ${E(p.age)}`:''}${p.out?` · <b class="bxl">${E(p.out)}</b>`:''}</small></span></header>
  <div class="bstat">${[['Rank in the league',p.rk||'–'],['Rank, '+(g.n||p.g).toLowerCase(),p.rp||'–'],['Rank this season alone',p.rks||'–']].map(x=>`<div><small>${E(x[0])}</small><b>${E(x[1])}</b></div>`).join('')}</div>
  <h3>This season</h3><div class="bstat">${C.map(c=>`<div title="${E(c.t)}"><small>${E(c.n)}</small><b>${fmtv(p.st[c.i],c)}</b></div>`).join('')}</div>
  <details class="bexp"><summary>What the numbers mean</summary><p>${C.map(c=>`<b>${E(c.n)}</b>: ${E(c.t)}`).join(' · ')}</p></details>
  <p class="bmut">ESPN's page for him (news, game log, past seasons) did not load, so this is BFS's own data. ${again}</p></div>`};
/* the player's place in these rankings, for his profile page */
B.prankOf=async(s,id)=>{if(!HAS.includes(s)||s==='epl')return null;const J=await B.data('pr_'+s);if(!J)return null;const L=J.players.filter(p=>String(p.e)===String(id));return L.length?{J,p:L.sort((a,b)=>b.o-a.o)[0]}:null};

// ---------------------------------------------------------------- award races and player ratings, answered in words
// (the bot's quick answers, and the facts its AI may use)
const SPX={wnba:/\bwnba\b/i,nba:/\bnba\b/i,nhl:/\bnhl\b|hockey/i,mlb:/\bmlb\b|(?<!college )baseball/i,ncaaf:/college football|\bcfb\b|heisman/i,ncaam:/college (basketball|hoops)|\bcbb\b/i,epl:/premier league|\bepl\b/i,laliga:/la ?liga/i,bund:/bundesliga/i,seriea:/serie a\b/i,ligue1:/ligue 1/i,mls:/\bmls\b/i,ucl:/champions league/i,nfl:/\bnfl\b|(?<!college )football/i};
const AWK=[[/best season|greatest season|best year\b/i,{nfl:'best',nba:'best',wnba:'best',mlb:'best',nhl:'best',ncaaf:'best',ncaam:'best'}],[/\bopoy\b|offensive player of the year/i,{nfl:'opoy'}],[/\bdpoy\b|defensive player of the year/i,{nfl:'dpoy',nba:'dpoy',wnba:'dpoy'}],[/\boroy\b|offensive rookie/i,{nfl:'oroy'}],[/\bdroy\b|defensive rookie/i,{nfl:'droy'}],
 [/rookie of the year|\broy\b|\broty\b/i,{nba:'roy',wnba:'roy',nfl:['oroy','droy'],mlb:['alroy','nlroy'],nhl:'calder'}],[/sixth man|6th man|\b6moy\b|\bsmoy\b/i,{nba:'smoy'}],[/most improved|\bmip\b/i,{nba:'mip'}],[/cy young/i,{mlb:['alcy','nlcy']}],[/heisman/i,{ncaaf:'heisman'}],
 [/\bhart\b/i,{nhl:'hart'}],[/vezina/i,{nhl:'vezina'}],[/norris trophy|\bthe norris\b/i,{nhl:'norris'}],[/\bcalder\b/i,{nhl:'calder'}],[/art ross/i,{nhl:'artross'}],[/rocket richard|richard trophy/i,{nhl:'richard'}],[/golden boot|top scorer/i,{epl:'boot',laliga:'boot',bund:'boot',seriea:'boot',ligue1:'boot',mls:'boot',ucl:'boot'}],
 [/\bmvps?\b|most valuable/i,{nfl:'mvp',nba:'mvp',wnba:'mvp',mlb:['almvp','nlmvp'],nhl:'hart',ncaaf:'heisman'}],[/player of the year|naismith|wooden/i,{ncaam:'poy',ncaaf:'heisman'}]];
const POSW={nfl:[['QB',/quarterbacks?|\bqbs?\b/i],['RB',/running backs?|\brbs?\b/i],['WR',/receivers?|\bwrs?\b/i],['TE',/tight ends?|\btes?\b/i],['EDGE',/edge|pass rushers?/i],['IDL',/defensive tackles?|interior linem/i],['LB',/linebackers?/i],['CB',/cornerbacks?|\bcorners?\b|\bcbs?\b/i],['S',/safet(y|ies)/i],['K',/kickers?/i]],
 mlb:[['SP',/starting pitchers?|starters?|\bpitchers?\b/i],['RP',/relievers?|closers?|relief/i],['C',/catchers?/i],['1B',/first base/i],['2B',/second base/i],['3B',/third base/i],['SS',/shortstops?/i],['LF',/left field/i],['CF',/center field/i],['RF',/right field/i],['DH',/designated hitter/i]],
 nba:[['G',/guards?/i],['F',/forwards?/i],['C',/centers?/i]],nhl:[['G',/goalies?|goaltenders?/i],['D',/defense?men|defenders?/i],['F',/forwards?|cent(er|re)s?|wingers?/i]],epl:[['GK',/goalkeepers?|keepers?/i],['DEF',/defenders?/i],['MID',/midfielders?/i],['FWD',/forwards?|strikers?/i]]};
POSW.wnba=POSW.ncaam=POSW.nba;POSW.ncaaf=POSW.nfl;
const sportIn=q=>Object.keys(SPX).find(k=>SPX[k].test(q))||null;
const PAST=/\b(19|20)\d\d\b|last (year|season)|all[- ]?time|ever\b|history|career|most (mvps?|awards)|who won/i,FAN=/fantasy|\bstart\b|\bsit\b|trade|waiver|pick ?up|\bdrop\b|\bdfs\b|dynasty|\bros\b|tonight|this week|projec|points|yards|touchdowns?|\btds?\b|sleeper|draft|buy|sell|stash/i;
async function awardAns(q){const m=AWK.find(([re])=>re.test(q));if(!m||PAST.test(q))return null;const L=await B.data('leaders');if(!L||!L.sports)return null;
 const lg=(/\b(AL|NL)\b/i.exec(q)||[])[1];let s=sportIn(q)||(lg&&m[1].mlb?'mlb':null);if(s==='nfl'&&!m[1].nfl)s=null;if(!s)s=Object.keys(m[1]).length===1||!m[1].nfl?Object.keys(m[1]).find(k=>L.sports[k]):'nfl';
 const ks=[].concat(m[1][s]||[]).filter(k=>s!=='mlb'||!lg||k.startsWith(lg.toLowerCase())),A=((L.sports[s]||{}).awards||[]).filter(a=>ks.includes(a.k)&&(a.rows||[]).length);if(!A.length)return null;
 const lo=q.toLowerCase(),nameHit=r=>{const w=r.n.toLowerCase().split(' ');return lo.includes(r.n.toLowerCase())||(w[w.length-1].length>4&&new RegExp('\\b'+w[w.length-1].replace(/[^a-z'-]/g,'')+'\\b').test(lo))};
 const html=A.map(a=>{const pct=a.rows[0].p!=null,h=a.rows.findIndex(nameHit),rows=a.rows.slice(0,5);if(h>4)rows.push(a.rows[h]);
  return `<p><b>${E(SP[s].n)} ${E(a.n)}</b>${a.final?' (final)':''}${a.won?`: won by <b>${E(a.won.w)}</b>`:''}</p><ol>${rows.map((r,i)=>`<li${i===5?` value="${h+1}"`:''}><b>${E(r.n)}</b> (${E(r.tm||'')}) · ${pct?`<b>${E(r.dv)}</b> to win · `:''}${E(r.line||r.dv||'')}</li>`).join('')}</ol>`}).join('');
 return {html:html+`<p class="m">${A[0].rows[0].p!=null?`These are BFS's own chances, learned from past votes. `:''}<a href="#s/${s}/leaders">See every ${E(SP[s].n)} race</a></p>`,ok:true,intent:'awards',voiced:1}}
const ratingLine=(s,J,p)=>`${p.n} (${p.t}, ${(J.groups.find(g=>g.k===p.g)||{}).n||p.g}): ${p.rk?`No. ${p.rk} in the league, `:''}No. ${p.rp} at the position${p.rks?`, on this season alone No. ${p.rks}`:''}`;
const findP=(J,q)=>{const n=x=>String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f.']/g,''),lo=' '+n(q).replace(/[^a-z0-9 -]+/g,' ')+' ';return J.players.filter(p=>p.n.length>4&&lo.includes(' '+n(p.n)+' '))};
async function rankAns(q){if(FAN.test(q)||PAST.test(q))return null;const how_=/how good is|player rat(ing|ed)|rated\b|\brating\b/i.test(q),top=/\b(best|top|greatest|rank(ed|ing|ings)?|power rank\w*)\b/i.test(q);if(!how_&&!top)return null;
 let s=sportIn(q);if(how_){for(const k of s?[s]:HAS){if(!HAS.includes(k))continue;const J=await B.data('pr_'+k),L=J?findP(J,q):[];if(L.length)return {html:L.slice(0,3).map(p=>`<p><b>${E(p.n)}</b> (${E(SP[k].n)}, ${E(p.t)}): ${p.rk?`<b>No. ${p.rk}</b> of all players and `:''}<b>No. ${p.rp}</b> of the ${E(one(J,p.g).toLowerCase())}${p.rks?`. On this season alone: No. ${p.rks}`:''}.</p>`).join('')+`<p class="m"><a href="#s/${k}/pr">See the ${E(SP[k].n)} player rankings</a></p>`,ok:true,intent:'player_rank',voiced:1}}}
 if(!top||!s||!HAS.includes(s))return null;const pos=(POSW[s]||[]).find(([,re])=>re.test(q));if(!pos&&!/player/i.test(q))return null;
 const J=await B.data('pr_'+s);if(!J)return null;const L=J.players.filter(p=>pos?p.g===pos[0]:p.rk).sort((a,b)=>pos?a.rp-b.rp:a.rk-b.rk).slice(0,10);if(!L.length)return null;
 return {html:`<p><b>Best ${pos?E(one(J,pos[0]).toLowerCase()):'players'} in ${s==='epl'?'the Premier League':s==='mlb'?'MLB':s==='ncaaf'||s==='ncaam'?E(SP[s].n.toLowerCase()):'the '+E(SP[s].n)} right now</b>, in BFS's player rankings:</p><ol>${L.map(p=>`<li><b>${E(p.n)}</b>${[p.t,pos?'':p.g].filter(Boolean).length?` (${E([p.t,pos?'':p.g].filter(Boolean).join(', '))})`:''}</li>`).join('')}</ol><p class="m">How good a player is, not his contract or fantasy value. <a href="#s/${s}/pr">Full rankings</a></p>`,ok:true,intent:'player_rank',voiced:1}}
B.quickAnswer=async q=>{try{return await awardAns(q)||await rankAns(q)}catch(e){console.warn('BFS quick answer',e);return null}};
{const f0=B.aiFacts;B.aiFacts=q=>{let t=f0(q);const out=[];try{HAS.forEach(s=>{const J=st.D['pr_'+s];if(!J||out.length>5)return;findP(J,q).slice(0,3).forEach(p=>out.push(`${SP[s].n} player ranking (how good he is, 1 is best): ${ratingLine(s,J,p)}.`));
  if(SPX[s].test(q)&&/best|top|rank/i.test(q)&&!FAN.test(q)){const pos=(POSW[s]||[]).find(([,re])=>re.test(q));out.push(`BFS player rankings, ${SP[s].n} ${pos?one(J,pos[0]).toLowerCase():'overall'}: `+J.players.filter(p=>pos?p.g===pos[0]:p.rk).sort((a,b)=>pos?a.rp-b.rp:a.rk-b.rk).slice(0,8).map((p,i)=>`${i+1}. ${p.n} (${p.t})`).join('; ')+'.')}})}catch(e){}return [t,...out].filter(Boolean).join('\n')}}

// ---------------------------------------------------------------- every stats table sorts by the column you tap
const val=td=>{if(!td)return null;const t=(td.dataset&&td.dataset.v)||td.textContent.trim();if(!t||/^[–-]$/.test(t))return null;let m=t.match(/^(\d+)-(\d+)(?:-(\d+))?$/);if(m){const w=+m[1],l=+m[2],d=+(m[3]||0);return w+l+d?(w+d/2)/(w+l+d)+w/1e4:0}
 m=t.replace(/,/g,'').match(/^[#+$▲▼]?\s*([-−]?\d*\.?\d+)/);return m?parseFloat(m[1].replace('−','-')):t.toLowerCase()};
document.addEventListener('click',e=>{const th=e.target.closest&&e.target.closest('table.bxt:not([data-nosort]) thead th');if(!th||e.target.closest('button,a,input,select'))return;
 const tb=th.closest('table'),body=tb.tBodies[0];if(!body||tb.tBodies.length>1||tb.tHead.rows.length>1||!th.textContent.trim())return;const rows=[...body.rows];if(rows.length<3||rows.some(r=>[...r.cells].some(c=>c.colSpan>1)||r.cells.length!==th.parentNode.cells.length))return;
 const i=th.cellIndex,was=th.getAttribute('aria-sort'),V=rows.map(r=>val(r.cells[i])),num=V.filter(v=>typeof v==='number').length>=V.filter(v=>typeof v==='string').length;
 const first=num&&!/^(rk|#|rank|l|losses|ga|pa|gb|era|whip|pos)$/i.test(th.textContent.trim())?-1:1,dir=was==='descending'?1:was==='ascending'?-1:first;
 [...th.parentNode.cells].forEach(c=>c.removeAttribute('aria-sort'));th.setAttribute('aria-sort',dir<0?'descending':'ascending');
 rows.map((r,k)=>[r,V[k],k]).sort((a,b)=>{const x=a[1],y=b[1];if(x==null||y==null)return x==null&&y==null?a[2]-b[2]:x==null?1:-1;if(typeof x!==typeof y)return typeof x==='number'?-1:1;return (x<y?-1:x>y?1:0)*dir||a[2]-b[2]}).forEach(x=>body.appendChild(x[0]))});
})();

/* How accurate is BFS? Every formula's record on past seasons, on one page (data/accuracy.json, written by sports/accuracy.py from the tests
   themselves). */
(()=>{
const B=BFS,E=BFSC.esc,pc=v=>v==null?'–':(v*100).toFixed(1)+'%',N=n=>n.toLocaleString('en-US'),ok=v=>v!=null&&v>=.75?' class="acok"':'';
const NM=s=>s==='soccer'?'Soccer (big five leagues)':s==='mma'?'UFC':(B.SP[s]||{}).n||s,AW={mvp:'MVP',opoy:'Offensive Player of the Year',dpoy:'Defensive Player of the Year',oroy:'Offensive Rookie of the Year',droy:'Defensive Rookie of the Year',roy:'Rookie of the Year',smoy:'Sixth Man',mip:'Most Improved',cy:'Cy Young',hart:'Hart Trophy',vezina:'Vezina',norris:'Norris',calder:'Calder',heisman:'Heisman',poy:'Player of the Year'};
const tbl=(h,r)=>`<div class="btw"><table class="bxt"><thead><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${r.join('')}</tbody></table></div>`;
// what a player does that his own numbers miss: where counting it helped, and where it didn't
const impact=I=>{const g=I.games,on=I.awards.filter(a=>a.used),off=I.awards.filter(a=>!a.used),nm=a=>`${E((B.SP[a.s]||{}).s||a.s.toUpperCase())} ${E(AW[a.k]||a.k)}`;
 return `<section class="panel"><h3>What the stats miss</h3><p>A receiver who draws two defenders opens the run game without touching the ball. A defender nobody shoots at doesn't get a block. BFS measures that part by looking at what happens to the whole team while a player is out there, with the other players taken out of it. These are the same tests with and without it.</p>
 ${tbl(['Game chances','Right before','Right now','Error before','Error now','Seasons better'],g.map(x=>`<tr><td><b>${E(NM(x.s))}</b> <small class="bmut">${N(x.n)} games</small></td><td>${pc(x.picked[0])}</td><td><b>${pc(x.picked[1])}</b></td><td>${x.ll[0].toFixed(4)}</td><td><b>${x.ll[1].toFixed(4)}</b></td><td>${x.up[0]} of ${x.up[1]}</td></tr>`))}
 <p class="bmut">The error is log loss: how far the chances were from what happened, where a coin flip scores 0.6931 and lower is better. These are the chances without a betting line. For hockey and football the step also counts who is in the lineup. The betting line already holds nearly all of this, so games with a line move less.</p>
 ${tbl(['Award','No. 1 right before','No. 1 right now','Votes'],on.map(a=>`<tr><td>${nm(a)}</td><td>${a.no1[0]}</td><td><b>${a.no1[1]}</b></td><td>${a.n}</td></tr>`))}
 <p><b>Where it didn't help, it isn't used:</b> ${off.map(nm).join(', ')}. The NFL power ranking doesn't use it either: a team's results already hold what its players do for each other. In baseball, a great hitter on deck was worth nothing measurable to the man at the plate over 720,000 plate appearances. For soccer and college football there is no open data on who was on the field, so BFS can't measure it there.</p>
 <details><summary><b>NFL players, position by position</b></summary>${tbl(['Position','His own numbers','With hidden impact','Years better'],I.players.map(p=>`<tr><td>${E(p[0])}</td><td>${p[1].toFixed(3)}</td><td><b>${p[2].toFixed(3)}</b></td><td>${p[3]?p[3]+' of 7':'not used'}</td></tr>`))}<p class="bmut">How closely BFS's order matched what teams then paid the same players (1 is a perfect match). Quarterbacks also get credit for their decisions: few throws a defender should have caught, few sacks that were their own fault.</p></details></section>`};
B.render.accuracy=async()=>{const A=await B.data('accuracy');if(!A)return '<div class="panel">The test results did not load. Try again in a moment.</div>';
 const T=A.awards.reduce((a,x)=>({n:a.n+x.n,e:a.e+x.end,t:a.t+x.top3,q:a.q+x.tq,q3:a.q3+x.tq3}),{n:0,e:0,t:0,q:0,q3:0});
 return `<div class="bday"><h2>How accurate is BFS?</h2><span class="bmut">Every formula, tested on past seasons it had not seen</span></div>
 <p>The mark BFS holds itself to is being right <b>three times in four</b>. Numbers that reach it are <span class="acok">green</span>. Some things in sports can't be called that often by anyone, betting markets included, and this page says so where it's true.</p>
 <section class="panel"><h3>Picking winners</h3>${BFSC.draw({type:'dumbbell',title:'Picks that were right: every game, and Strong Picks only',unit:'%',legend:['Every game','Strong Picks','75%'],rows:A.picks.map(x=>({k:x.s==='soccer'?'Soccer':x.s==='mma'?'UFC':(B.SP[x.s]||{}).s||NM(x.s),a:+(100*x.all).toFixed(1),b:+(100*x.strong).toFixed(1),lg:75,good:'high'}))})}
 <details class="blearn"><summary><b>How to read this chart</b></summary><p>Each row is a sport. One dot is how often BFS's pick won over every game in the test; the other is the same for Strong Picks only. The farther right a dot sits, the more often it was right, and 50 is a coin flip. The upright mark is 75%. Soccer starts lower because a match can also end in a draw, so a blind guess is right about a third of the time.</p></details>
 ${tbl(['Sport','Every game','Strong Picks','Seasons'],A.picks.map(x=>`<tr><td><b>${E(NM(x.s))}</b></td><td><span${ok(x.all)}>${pc(x.all)}</span> <small class="bmut">of ${N(x.n)}</small></td><td><span${ok(x.strong)}>${pc(x.strong)}</span> <small class="bmut">of ${N(x.sn)}</small></td><td>${E(x.from)} to ${E(x.to)}</td></tr>`))}
 <p><b>Why "every game" can't reach 75% in most sports.</b> Two evenly matched teams are a coin flip, and leagues are built to have many of those. The betting market, with everything anyone knows in it, lands within a point or so of BFS in these same tests. So every game keeps its honest chance, and the ones BFS can call three times in four get a ${B.STRONG} badge.</p>
 <details><summary><b>Season by season</b></summary>${A.picks.map(x=>`<h4>${E(NM(x.s))} <small class="bmut">Strong Pick: ${Math.round(x.at*100)}% or likelier</small></h4>${tbl(['Season','Every game','Strong Picks'],x.by.slice().reverse().map(b=>`<tr><td>${E(b[0])}</td><td>${pc(b[1])}</td><td><span${ok(b[2])}>${pc(b[2])}</span>${b[3]?` <small class="bmut">of ${N(b[3])}</small>`:''}</td></tr>`))}`).join('')}</details></section>
 <section class="panel"><h3>Who makes the playoffs</h3><p>Every league's season was stopped a quarter, half and three quarters of the way through, played out thousands of times from there, and compared with who really got in.</p>
 ${tbl(['League','After a quarter','At halfway','After three quarters','Miss on final wins, halfway','Seasons'],A.odds.map(o=>`<tr><td><b>${E(NM(o.s))}</b></td>${o.at.map(a=>`<td><span${ok(a[1])}>${pc(a[1])}</span></td>`).join('')}<td>${o.at[1][2]} <small class="bmut">(today's pace: ${o.at[1][3]})</small></td><td>${o.from} to ${o.to} <small class="bmut">(${o.k})</small></td></tr>`))}</section>
 <section class="panel"><h3>Award races</h3><p>The last ten votes of every award, each one predicted by a model that never saw it. At the end of the season BFS's No. 1 won <b>${T.e} of ${T.n}</b> (${pc(T.e/T.n)}) and the winner was in its top three <b><span${ok(T.t/T.n)}>${pc(T.t/T.n)}</span></b> of the time. With a quarter of the season left it was ${pc(T.q/T.n)} and ${pc(T.q3/T.n)}.</p>
 ${tbl(['League','No. 1 won','Winner in the top 3','No. 1 won, three quarters in'],A.awards.map(x=>`<tr><td><b>${E(NM(x.s))}</b></td><td><span${ok(x.end/x.n)}>${x.end} of ${x.n}</span></td><td><span${ok(x.top3/x.n)}>${x.top3} of ${x.n}</span></td><td>${x.tq} of ${x.n}</td></tr>`))}
 <details><summary><b>Award by award</b></summary>${tbl(['Award','No. 1 won','Winner in the top 3','No. 1 won, three quarters in'],A.awards.flatMap(x=>x.each.map(a=>`<tr><td>${E((B.SP[x.s]||{}).s||x.s.toUpperCase())} ${E(AW[a[0]]||a[0])}</td><td><span${ok(a[1]/a[3])}>${a[1]} of ${a[3]}</span></td><td><span${ok(a[2]/a[3])}>${a[2]} of ${a[3]}</span></td><td>${a[4]} of ${a[3]}</td></tr>`)))}</details>
 <p><b>The percentages mean what they say.</b> Favorites BFS had near ${A.cal.map(c=>Math.round(100*c[0])+'%').join(', ')} at the end of a season won ${A.cal.map(c=>Math.round(100*c[1])+'%').join(', ')} of the time. Voters are people, so a close race stays a close race.</p></section>
 ${A.impact?impact(A.impact):''}
 <section class="panel"><h3>Player rankings</h3><p>There's no box score for "best player," so the test is whether BFS's ratings match something it wasn't shown: how the player did next, or for the NFL what teams then paid him. The number is a correlation: 0 means no link, 1 a perfect one. "Last season" is what you'd get from last season's numbers alone.</p>
 <details open><summary><b>Every position</b></summary>${tbl(['Players','BFS','Last season alone','Tested on'],A.players.flatMap(x=>x.pos.map(p=>`<tr><td>${E((B.SP[x.s]||{}).s||x.s.toUpperCase())}${p[0]==='ALL'?'':' '+E(p[0])}</td><td><b>${p[1].toFixed(2)}</b></td><td>${p[2]!=null?p[2].toFixed(2):'–'}</td><td>${N(p[3])} <small class="bmut">${p[4]===p[5]?p[4]:p[4]+' to '+p[5]}</small></td></tr>`)))}</details>
 <p class="bmut">Goalies, and soccer players with one season of open data, are the hardest to rate. Their rankings are BFS's best estimate and should be read that way.</p></section>`};
})();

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

/* BFS tools: playoff odds with a season you can play out yourself, any two teams side by side, the injury report, table downloads and
   calendar files. The simulator is bfs_sim.js (tested on past seasons by research/sim_bt.py; TEST below is what that test found). */
(()=>{
const B=BFS,SP=B.SP,E=BFSC.esc,st=B.st,$=id=>document.getElementById(id),sg=BFSC.sgn;
const ODDS=['nba','nhl','nfl','mlb','wnba'],INJ=['nfl','nba','nhl','mlb','wnba'];
const lg=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}},ls=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const T0=Date.UTC(2000,0,1),dt=t=>new Date(T0+t*864e5),day=t=>dt(t).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
const ago=iso=>{const m=(Date.now()-new Date(iso))/6e4;return m<60?Math.max(1,Math.round(m))+' min ago':m<2880?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'};
const head=(t,sub)=>`<div class="bday"><h2>${t}</h2>${sub?`<span class="bmut">${sub}</span>`:''}</div>`;
const lgo=m=>B.logo(m.logo,m.ab),nm=m=>m.s||m.n||m.ab;
/* a chance as people read it: never a flat 0% or 100% */
const pct=p=>p==null?'–':p>.99?'&gt;99%':p<.01?'&lt;1%':Math.round(100*p)+'%';
const heat=(p,k,c)=>`<td class="odc${c?' '+c:''}" style="--o:${Math.round(100*Math.min(1,p*(k||1)))}%" data-v="${(100*p).toFixed(2)}">${pct(p)}</td>`;
/*TEST*/const TEST={"nfl":{"y":[2020,2025],"n":6,"c":[[0.028,0.013,156],[0.19,0.268,97],[0.399,0.416,77],[0.614,0.579,76],[0.803,0.753,77],[0.967,0.968,93]],"b":[0.1332,0.1875]},"nba":{"y":[2021,2026],"n":6,"c":[[0.016,0.024,126],[0.203,0.2,65],[0.418,0.455,55],[0.598,0.603,58],[0.793,0.753,81],[0.974,0.974,155]],"b":[0.1078,0.1248]},"nhl":{"y":[2015,2026],"n":10,"c":[[0.024,0.023,222],[0.205,0.191,141],[0.404,0.438,96],[0.603,0.574,94],[0.81,0.8,140],[0.975,0.988,243]],"b":[0.1065,0.2051]},"mlb":{"y":[2022,2026],"n":5,"c":[[0.025,0.02,150],[0.19,0.284,74],[0.391,0.327,55],[0.609,0.717,46],[0.799,0.667,51],[0.973,0.959,74]],"b":[0.123,0.1733]},"wnba":{"y":[2016,2026],"n":9,"c":[[0.027,0.018,56],[0.185,0.121,33],[0.404,0.304,23],[0.596,0.606,33],[0.816,0.863,51],[0.984,1.0,140]],"b":[0.064,0.1027]}};/*END*/      // written from research/results_sim.json

// ---------------------------------------------------------------- running the simulator (in the background when the browser can)
let WK=null,JOB=0;const WAIT={};
function run(sport,D,o){
 const d={teams:{},games:(D.games||[]).filter(g=>!g[7]).map(g=>[0,0,g[2],g[3],g[4],g[5],0,0]),rest:D.rest||[],model:{s:D.model.s,hfa:D.model.hfa}};
 for(const t in D.teams){const m=D.teams[t];d.teams[t]={P:m.P,w:m.w,l:m.l,t:m.t,otl:m.otl,conf:m.conf}}
 return new Promise(ok=>{const here=()=>setTimeout(()=>ok(BFSSIM.sim(sport,d,o)),20);
  try{if(!WK){WK=new Worker(URL.createObjectURL(new Blob([`const S=(${BFSSIM.src})();onmessage=e=>{const [i,s,d,o]=e.data;postMessage([i,S.sim(s,d,o)])}`],{type:'text/javascript'})));WK.onmessage=e=>{const f=WAIT[e.data[0]];delete WAIT[e.data[0]];if(f)f(e.data[1])};WK.onerror=()=>{WK=0;Object.keys(WAIT).forEach(k=>{WAIT[k](null);delete WAIT[k]})}}
   const i=++JOB;WAIT[i]=r=>r?ok(r):here();WK.postMessage([i,sport,d,o])}catch(e){WK=0;here()}})}
const BASE={};
async function base(sport,D){const k=sport+D.at;if(!BASE[k]){const m=(D.rest||[]).length?(D.rest.filter(r=>r[0]<D.rest[0][0]+8).length):0;BASE[k]=run(sport,D,{n:4000,watch:Math.min(120,m)})}return BASE[k]}

// ---------------------------------------------------------------- Playoff odds
const PK=s=>'bfs_picks_'+s,gk=r=>r[1]+'|'+r[2]+'|'+r[0];
const q0=s=>{const S=st.od||(st.od={});return S[s]||(S[s]={cf:'',team:'',days:3,all:false})};
const LAB={nba:{in:'Playoffs',bye:'Top 6',byt:'Straight into the playoffs, no play-in'},nhl:{in:'Playoffs'},nfl:{in:'Playoffs',bye:'No. 1',byt:'The No. 1 seed: a week off and home games'},mlb:{in:'Playoffs',bye:'Bye',byt:'A top-two seed: skips the wild card round'},wnba:{in:'Playoffs',bye:'No. 1',byt:'The best record in the league'}};
const FMT={nba:"The top six in each conference are in. Teams seven to ten play the play-in for the last two places. Every series is best of seven.",
 nhl:"The top three in each division are in, plus the next two in each conference (wild cards). A win is 2 points, a loss after 60 minutes 1. Every series is best of seven.",
 nfl:"Four division winners and three wild cards in each conference. The No. 1 seed skips the first round. One game a round, at the better seed, and a neutral field for the Super Bowl.",
 mlb:"Three division winners and three wild cards in each league. The top two seeds skip the best-of-three wild card round. Then best of five, seven and seven.",
 wnba:"The eight best records are in, whatever the conference. Best of three, then five, then seven."};
function how(sport,D){const t=TEST[sport];
 return `<details class="panel bexp"><summary><b>How these odds work, and how accurate they are</b></summary>
 <p><b>What it does.</b> BFS plays the rest of the season 4,000 times. For every game left, a computer draws a winner using BFS's win chance for that game, so a 70% favorite wins about 7 times in 10. Then it works out who gets in and plays the playoffs, series by series. A 40% chance means the team made it in about 1,600 of the 4,000 seasons.</p>
 <p><b>The win chance</b> comes from the gap between the two teams' <a href="#s/${sport}/power">BFS Power</a> plus the home edge. In each simulated season every team is also made a bit better or worse than its rating, because no rating is exactly right.</p>
 <p><b>The format.</b> ${FMT[sport]} Ties in the standings go to the head-to-head record, then the conference record, then a coin flip. The leagues have longer lists of tiebreakers, so a tie on the last day can come out differently.</p>
 ${t?`<p><b>How it did on past seasons.</b> The same simulator was run at a quarter, half and three quarters of ${t.n} past ${E(SP[sport].n)} seasons (${t.y[0]} to ${t.y[1]}), using only what was known on that day:</p>
 <div class="btw"><table class="bxt" data-nosort><thead><tr><th>BFS said</th>${t.c.map(c=>`<th>${Math.round(100*c[0])}%</th>`).join('')}</tr></thead><tbody><tr><td>They made it</td>${t.c.map(c=>`<td>${Math.round(100*c[1])}%</td>`).join('')}</tr><tr><td class="bmut">Teams</td>${t.c.map(c=>`<td class="bmut">${c[2]}</td>`).join('')}</tr></tbody></table></div>
 <p>Good odds are honest odds: teams given a 20% chance should make it about 20% of the time. At the halfway point BFS's average error (Brier score, lower is better) was ${t.b[0].toFixed(3)}, against ${t.b[1].toFixed(3)} for simply saying "whoever is in a spot today makes it". The title chances are the least certain part: one champion a year is too few to test them as well.</p>`:''}
 <p><b>What it can't see.</b> A trade, a coming injury or a team resting its stars in the last week.</p></details>`}
const LAST={};
B.render.odds=async sport=>{
 const D=await B.data(sport);if(!D||!window.BFSSIM)return '<div class="panel">The odds are not available right now.</div>';
 if(!(D.rest||[]).length)return `${head(`${E(SP[sport].n)} playoff odds <small class="bmut">${E(D.slabel)}</small>`,'')}<div class="panel"><p>${D.state==='off'?`The ${E(D.slabel)} season is over. The odds come back by themselves when the next schedule starts.`:`Every regular season game has been played, so the playoff teams are known. BFS's chance for each playoff game is on the <a href="#s/${sport}/scores">scores page</a>.`}</p><p><button class="btn" type="button" onclick="location.hash='s/${sport}/power'">See the Power Rankings</button></p></div>${how(sport,D)}`;
 const S=q0(sport),keys=new Set(D.rest.map(gk)),saved=lg(PK(sport),{}),picks={};Object.keys(saved).forEach(k=>{if(keys.has(k))picks[k]=saved[k]});
 const np=Object.keys(picks).length,R0=await base(sport,D),R=np?await run(sport,D,{n:4000,watch:R0.games.length,picks}):R0;LAST[sport]={D,R0,R};
 const L=LAB[sport],T=D.teams,hk=sport==='nhl',cfs=[...new Set(Object.values(R.teams).map(x=>x.cf))].filter(Boolean).sort();
 const opp={};D.rest.forEach(r=>{[[r[1],r[2]],[r[2],r[1]]].forEach(([a,b])=>{if(T[a]&&T[b])(opp[a]=opp[a]||[]).push(T[b].P)})});
 const ids=Object.keys(R.teams).filter(t=>!S.cf||R.teams[t].cf===S.cf).sort((a,b)=>R.teams[b].make-R.teams[a].make||R.teams[b].w-R.teams[a].w);
 const chg=t=>{const d=Math.round(100*(R.teams[t].make-R0.teams[t].make));return np&&d?`<i class="bch ${d>0?'bxup':'bxdn'}">${d>0?'▲'+d:'▼'+-d}</i>`:''};
 const row=t=>{const x=R.teams[t],m=T[t],o=opp[t]||[],gp=m.w+m.l+(m.t||0)+(m.otl||0)+o.length;
  return `<tr class="${S.team===t?'bxme':''}"><td class="btm"><button type="button" class="odt" data-odt="${E(t)}" title="What this team needs">${lgo(m)}<span><b class="hm2">${E(m.n||m.ab)}</b><b class="sm2">${E(nm(m))}</b><small>${E(x.dv)}</small></span></button></td><td>${E(m.rec)}</td><td data-v="${x.mid}" title="80% of the simulated seasons: ${x.lo} to ${x.hi}${hk?' points':' wins'}">${hk?`${x.mid} pts`:`${Math.round(x.w)}-${Math.max(0,Math.round(gp-x.w-(m.t||0)))}`}</td>${`<td class="odc" style="--o:${Math.round(100*x.make)}%" data-v="${(100*x.make).toFixed(2)}">${pct(x.make)}${chg(t)}</td>`}${sport==='wnba'?'':heat(x.div,1,'hm')}${L.bye?heat(x.bye,1,sport==='wnba'?'':'hm'):''}${heat(x.title,2)}<td class="hm" data-v="${o.length?(o.reduce((a,b)=>a+b,0)/o.length).toFixed(3):''}">${o.length?sg(o.reduce((a,b)=>a+b,0)/o.length,hk||sport==='mlb'?2:1):'–'}</td></tr>`};
 return `${head(`${E(SP[sport].n)} playoff odds <small class="bmut">${E(D.slabel)}</small>`,`${R.left.toLocaleString()} games left · updated ${E(ago(D.at))}`)}
 ${how(sport,D)}
 ${cfs.length>1?`<div class="pills odcf"><button type="button" class="${S.cf?'':'on'}" data-odc="">Everyone</button>${cfs.map(c=>`<button type="button" class="${S.cf===c?'on':''}" data-odc="${E(c)}">${E(c)}</button>`).join('')}</div>`:''}
 ${np?`<div class="bxnote odn">These odds include your ${np} pick${np===1?'':'s'}. <button type="button" class="ghost" data-odx="clear">Clear my picks</button></div>`:''}
 <div id="odteam">${S.team&&T[S.team]?teamBox(sport,S.team):''}</div>
 <div class="bxtools"><button type="button" class="ghost" data-csv="${E(sport)}-playoff-odds">Download this table</button></div>
 <div class="btw"><table class="bxt bpow odtb"><thead><tr><th>Team</th><th>Now</th><th title="The middle of the simulated seasons">Finish</th><th title="Makes the playoffs">${L.in}</th>${sport==='wnba'?'':'<th class="hm" title="Wins its division">Division</th>'}${L.bye?`<th class="${sport==='wnba'?'':'hm'}" title="${E(L.byt)}">${L.bye}</th>`:''}<th title="Wins the title">Title</th><th class="hm" title="Average BFS Power of the opponents still to come: higher is harder">Sched left</th></tr></thead><tbody>${ids.map(row).join('')}</tbody></table></div>
 <p class="bmut bfoot">Tap a team to see which games matter most to it. Tap a column to sort.</p>
 ${big(sport)}${play(sport,picks)}`};
/* the games in the next week that move the most: how far apart a win and a loss leave each team */
const sw=g=>[g.h[0]==null||g.h[1]==null?0:g.h[0]-g.h[1],g.a[0]==null||g.a[1]==null?0:g.a[0]-g.a[1]];
function big(sport){const {D,R0}=LAST[sport],T=D.teams,G=R0.games.map(g=>({g,s:sw(g)})).filter(x=>T[x.g.r[1]]&&T[x.g.r[2]]).sort((a,b)=>Math.abs(b.s[0])+Math.abs(b.s[1])-Math.abs(a.s[0])-Math.abs(a.s[1])).slice(0,6).filter(x=>Math.abs(x.s[0])+Math.abs(x.s[1])>=.03);if(!G.length)return '';
 const side=(t,v)=>`<div class="ods">${lgo(T[t])}<b>${E(T[t].ab||nm(T[t]))}</b><span><i class="bxup">win ${pct(v[0])}</i><i class="bxdn">lose ${pct(v[1])}</i></span></div>`;
 return `<h3>The games that matter most this week</h3><p class="bmut">Each team's playoff chance with a win and with a loss.</p><div class="odb">${G.map(({g})=>`<div class="panel"><small class="bmut">${E(day(g.r[0]))}</small>${side(g.r[2],g.a)}${side(g.r[1],g.h)}</div>`).join('')}</div>`}
function teamBox(sport,t){const {D,R,R0}=LAST[sport],T=D.teams,m=T[t],x=R.teams[t],G=R0.games.filter(g=>g.r[1]===t||g.r[2]===t).slice(0,8);
 return `<div class="panel odq"><div class="bsech"><h3>${lgo(m)} ${E(m.n||m.ab)}</h3><button type="button" class="ghost" data-odt="">Close</button></div>
 <div class="bstat">${[['Playoffs',pct(x.make)],['Title',pct(x.title)],[sport==='nhl'?'Points, 8 times in 10':'Wins, 8 times in 10',`${x.lo} to ${x.hi}`]].map(a=>`<div><small>${a[0]}</small><b>${a[1]}</b></div>`).join('')}</div>
 ${G.length?`<div class="btw"><table class="bxt" data-nosort><thead><tr><th>Next games</th><th>Chance to win</th><th>With a win</th><th>With a loss</th></tr></thead><tbody>${G.map(g=>{const h=g.r[1]===t,v=h?g.h:g.a,o=T[h?g.r[2]:g.r[1]];return `<tr><td>${E(day(g.r[0]))} ${h?'vs':'at'} ${lgo(o)} ${E(o.ab||nm(o))}</td><td>${pct(h?g.p:1-g.p)}</td><td class="bxup">${pct(v[0])}</td><td class="bxdn">${pct(v[1])}</td></tr>`}).join('')}</tbody></table></div><p class="bmut">With a win, with a loss: the team's playoff chance in the simulated seasons where it won or lost that game.</p>`:'<p class="bmut">No games in the next week.</p>'}
 <p><button class="btn" type="button" onclick="location.hash='team/${sport}/${E(t)}'">Team page</button></p></div>`}
function play(sport,picks){const {D,R0}=LAST[sport],T=D.teams,S=q0(sport),mine=new Set(((lg('bfs_fav',{})||{}).t||[]).filter(k=>k.startsWith(sport+':')).map(k=>k.split(':')[1])),days={};
 let L=D.rest.filter(r=>T[r[1]]&&T[r[2]]);if(S.team)L=L.filter(r=>r[1]===S.team||r[2]===S.team);
 const P=new Map(R0.games.map(g=>[gk(g.r),g.p])),M=D.model,pr=r=>P.get(gk(r))??B.winP(M,T[r[1]].P-T[r[2]].P+(r[3]?0:M.hfa));
 L.forEach(r=>(days[dt(r[0]).toLocaleDateString('en-CA')]=days[dt(r[0]).toLocaleDateString('en-CA')]||[]).push(r));const ks=Object.keys(days),sh=ks.slice(0,S.team?S.days*4:S.days);
 const b=(r,s,p)=>{const t=T[s==='h'?r[1]:r[2]],on=picks[gk(r)]===s;return `<button type="button" class="odp${on?' on':''}" aria-pressed="${on}" data-odp="${E(gk(r))}" data-s="${s}">${lgo(t)}<b>${E(t.ab||nm(t))}</b><small>${pct(p)}</small></button>`};
 return `<h3>Play it out yourself</h3><p class="bmut">Pick the winners you expect${S.team?` in the ${E(nm(T[S.team]))} games`:''} and every chance above changes with them. Tap a pick again to take it back. Your picks stay on this device.</p>
 ${sh.map(k=>`<div class="odd"><h4>${E(day(days[k][0][0]))}</h4><div class="odg">${days[k].map(r=>{const p=pr(r);return `<div class="odm${mine.has(r[1])||mine.has(r[2])?' my':''}">${b(r,'a',1-p)}<i>at</i>${b(r,'h',p)}</div>`}).join('')}</div></div>`).join('')}
 <div class="odx">${ks.length>sh.length?`<button type="button" class="ghost" data-odx="more">Show more days</button>`:''}<button type="button" class="ghost" data-odx="fav">Pick every favorite shown</button>${Object.keys(picks).length?'<button type="button" class="ghost" data-odx="clear">Clear my picks</button>':''}</div>`}
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-odc],[data-odt],[data-odp],[data-odx]');if(!t||st.view!=='odds')return;const s=st.sport,S=q0(s),d=t.dataset;
 if('odc' in d)S.cf=d.odc;
 else if('odt' in d){S.team=S.team===d.odt?'':d.odt;S.days=3;B.refresh();if(S.team)setTimeout(()=>{const x=$('odteam');if(x)x.scrollIntoView({block:'nearest',behavior:'smooth'})},400);return}
 else if('odp' in d){const P=lg(PK(s),{});if(P[d.odp]===d.s)delete P[d.odp];else P[d.odp]=d.s;ls(PK(s),P);t.classList.add('wait')}
 else if(d.odx==='more')S.days+=4;
 else if(d.odx==='clear')ls(PK(s),{});
 else if(d.odx==='fav'){const P=lg(PK(s),{});document.querySelectorAll('.odm').forEach(m=>{const [a,h]=m.querySelectorAll('.odp');if(m.querySelector('.odp.on'))return;const f=parseInt(h.textContent.replace(/^\D*/,''))>=50?h:a;P[f.dataset.odp]=f.dataset.s});ls(PK(s),P)}
 B.refresh()});

// ---------------------------------------------------------------- any two teams side by side
function wins(D,sport,a,b,home){const T=D.teams,M=D.model,g={h:{id:a},a:{id:b},neutral:!home,date:0,id:'x'};
 if(B.isSoc(sport))return B.bfsOdds3(sport,g,{...D,next:[]});const p=B.winP(M,T[a].P-T[b].P+(home?M.hfa:0));return {h:p,a:1-p}}
B.showVs=async(sport,a,b)=>{
 B.ov('<div class="bload">Loading…</div>','team');const [D,PR]=await Promise.all([B.data(sport),B.data('pr_'+sport).catch(()=>null)]);if(!D||!D.teams){B.ov('<div class="panel">These teams are not available right now.</div>');return}
 const T=D.teams,O=D.order;a=T[a]?a:O[0];b=T[b]&&b!==a?b:O.find(t=>t!==a);const A=T[a],C=T[b],soc=B.isSoc(sport),post=g=>!soc&&!!g[7],dg=['nhl','mlb'].includes(sport)||soc?2:1;
 const sel=(v,o,k)=>`<select data-vs="${k}" aria-label="${k==='a'?'First':'Second'} team">${O.slice().sort((x,y)=>(T[x].n||'').localeCompare(T[y].n||'')).map(t=>`<option value="${E(t)}"${t===v?' selected':''}${t===o?' disabled':''}>${E(T[t].n||T[t].ab)}</option>`).join('')}</select>`;
 const num=v=>typeof v==='number'?v:null,R=[['BFS Power',A.P,C.P,v=>sg(v,dg)],['Power rank',A.rk,C.rk,v=>'#'+v,1],['Offense',A.off,C.off,v=>sg(v,dg)],['Defense',A.def,C.def,v=>sg(v,dg)],[soc?'Goals a match':'Scored a game',A.pf,C.pf,v=>v.toFixed(dg===2?2:1)],[soc?'Goals against a match':'Allowed a game',A.pa,C.pa,v=>v.toFixed(dg===2?2:1),1],['Schedule faced',A.sos,C.sos,v=>sg(v,dg)]].filter(r=>num(r[1])!=null&&num(r[2])!=null);
 const cell=(v,o,f,low)=>`<td class="${v!==o&&(low?v<o:v>o)?'prb':''}">${f(v)}</td>`;
 const ws=[[`On neutral ${sport==='nhl'?'ice':['nba','wnba','ncaam'].includes(sport)?'floor':'ground'}`,wins(D,sport,a,b,0)],[`At ${nm(A)}`,wins(D,sport,a,b,1)],[`At ${nm(C)}`,(x=>x&&{h:x.a,a:x.h,d:x.d})(wins(D,sport,b,a,1))]].filter(x=>x[1]);
 const res=(t,o)=>D.games.filter(g=>!post(g)&&(g[2]===t&&g[3]===o||g[3]===t&&g[2]===o)&&g[4]!=null),met=res(a,b);
 const opps=t=>{const m={};D.games.forEach(g=>{if(post(g)||g[4]==null)return;const h=g[2]===t;if(!h&&g[3]!==t)return;const o=h?g[3]:g[2],w=h?g[4]-g[5]:g[5]-g[4];(m[o]=m[o]||[0,0,0,0]);m[o][w>0?0:w<0?1:2]++;m[o][3]+=w});return m};
 const oa=opps(a),ob=opps(b),com=Object.keys(oa).filter(o=>ob[o]&&o!==a&&o!==b&&T[o]),tot=m=>com.reduce((s,o)=>s.map((x,i)=>x+m[o][i]),[0,0,0,0]),ta=tot(oa),tb=tot(ob),rc=x=>`${x[0]}-${x[1]}${x[2]?'-'+x[2]:''}`,gp=x=>x[0]+x[1]+x[2];
 const nx=(D.next||[]).find(g=>g.h===a&&g.a===b||g.h===b&&g.a===a),pl=t=>PR&&PR.players?PR.players.filter(p=>String(p.ti)===String(t)&&p.rk).sort((x,y)=>x.rk-y.rk).slice(0,4):[];const pa=pl(a),pb=pl(b);
 const ol=t=>{const p=pl(t);return `<div class="panel"><h4>${lgo(T[t])} ${E(nm(T[t]))}</h4><ol class="bmini prmini">${p.map(p=>`<li><a href="${p.e&&sport!=='epl'?`#p/${sport}/${E(p.e)}`:`#s/${sport}/pr`}"><span>${E(p.n)} <small>${E(p.p||p.g)}${p.out?' · '+E(p.out):''}</small></span><b>No. ${p.rk}</b></a></li>`).join('')}</ol></div>`};
 B.ov(`<h2 class="vsh">${E(SP[sport].s||SP[sport].n)} team comparison</h2><div class="vsp">${sel(a,b,'a')}<button type="button" class="ghost" data-vsw="1" aria-label="Swap the teams">⇄</button>${sel(b,a,'b')}</div>
 <div class="vst"><a href="#team/${sport}/${E(a)}">${B.logo(A.logo,A.ab,'tlb')}<b>${E(A.n||A.ab)}</b><small>${E(A.rec)}</small></a><span>vs</span><a href="#team/${sport}/${E(b)}">${B.logo(C.logo,C.ab,'tlb')}<b>${E(C.n||C.ab)}</b><small>${E(C.rec)}</small></a></div>
 <h3>Who wins if they play today?</h3><div class="btw"><table class="bxt" data-nosort><thead><tr><th></th><th>${E(A.ab||nm(A))}</th>${soc?'<th>Draw</th>':''}<th>${E(C.ab||nm(C))}</th></tr></thead><tbody>${ws.map(([k,p])=>`<tr><td>${E(k)}</td><td class="${p.h>p.a?'prb':''}">${pct(p.h)}</td>${soc?`<td>${pct(p.d)}</td>`:''}<td class="${p.a>p.h?'prb':''}">${pct(p.a)}</td></tr>`).join('')}</tbody></table></div>
 <p class="bmut">From the two teams' BFS Power and the usual home edge. Rest, injuries and starting pitchers count too once a real game is on the schedule.${nx&&nx.p!=null?` They play ${E(new Date(nx.date).toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'}))}: <a href="#g/${sport}/${E(nx.id)}">BFS gives ${E(nm(T[nx.p>=.5?nx.h:nx.a]))} ${pct(Math.max(nx.p,1-nx.p))}</a>.`:''}</p>
 <h3>Side by side</h3><div class="btw"><table class="bxt" data-nosort><thead><tr><th></th><th>${E(A.ab||nm(A))}</th><th>${E(C.ab||nm(C))}</th></tr></thead><tbody>${R.map(([k,x,y,f,low])=>`<tr><td>${k}</td>${cell(x,y,f,low)}${cell(y,x,f,low)}</tr>`).join('')}${A.l10?`<tr><td>Last ten</td><td>${E(A.l10)}</td><td>${E(C.l10||'')}</td></tr>`:''}${A.strk?`<tr><td>Streak</td><td>${E(A.strk)}</td><td>${E(C.strk||'')}</td></tr>`:''}</tbody></table></div>
 ${A.hist&&C.hist&&A.hist.length>2?BFSC.draw({type:'line',title:`BFS Power, ${D.slabel}`,y:'Against an average team',series:[{name:nm(A),color:A.c,pts:A.hist},{name:nm(C),color:C.c,pts:C.hist}]}):''}
 <h3>This season</h3>${met.length?`<div class="sglist">${met.map(g=>{const h=T[g[2]],w=T[g[3]];return `<a class="tmrow" href="#g/${sport}/${E(g[0])}"><span class="tmd">${E(day(g[1]))}</span><span class="btm2">${E(nm(w))} at ${E(nm(h))}</span><b class="tmr">${g[5]}-${g[4]}</b></a>`}).join('')}</div>`:'<p class="bmut">They have not met yet.</p>'}
 ${com.length>1?`<p>Against the <b>${com.length}</b> teams both have played: ${E(nm(A))} <b>${rc(ta)}</b> (${sg(ta[3]/gp(ta),1)} a game), ${E(nm(C))} <b>${rc(tb)}</b> (${sg(tb[3]/gp(tb),1)} a game).</p>`:''}
 ${pa.length&&pb.length?`<h3>Best players</h3><div class="bgrid2">${ol(a)}${ol(b)}</div><p class="bmut">Their places among all players in BFS's player rankings, right now.</p>`:''}`,'team');st.vs=[sport,a,b]};
document.addEventListener('change',e=>{const s=e.target.closest&&e.target.closest('[data-vs]');if(!s||!st.vs)return;const [sp,a,b]=st.vs;location.hash=s.dataset.vs==='a'?`vs/${sp}/${s.value}/${b}`:`vs/${sp}/${a}/${s.value}`});
document.addEventListener('click',e=>{const s=e.target.closest&&e.target.closest('[data-vsw]');if(s&&st.vs)location.hash=`vs/${st.vs[0]}/${st.vs[2]}/${st.vs[1]}`});

// ---------------------------------------------------------------- the injury report, with how good each missing player is
const FL=x=>String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f.'’]/g,'').replace(/\s+(jr|sr|ii|iii|iv)$/,'').trim();
B.render.inj=async sport=>{
 let [r,D,PR]=await Promise.all([fetch(`https://site.api.espn.com/apis/site/v2/sports/${SP[sport].e}/injuries`).then(x=>{if(!x.ok)throw new Error(x.status);return x.json()}).catch(()=>null),B.data(sport),B.data('pr_'+sport).catch(()=>null)]);
 const old=!r;      // ESPN didn't answer: the rated players who were out at BFS's last update
 if(old){const g={};((PR&&PR.players)||[]).filter(p=>p.out&&D&&D.teams[p.ti]).forEach(p=>{(g[p.ti]=g[p.ti]||[]).push({athlete:{displayName:p.n,links:[{href:'/id/'+p.e}],position:{abbreviation:p.p||p.g}},status:p.out})});r={injuries:Object.keys(g).map(id=>({id,displayName:D.teams[id].n,injuries:g[id]}))}}
 if(old&&!r.injuries.length)return `${head(`${E(SP[sport].n)} injury report`,'Live from ESPN')}<div class="panel">ESPN's injury report did not load, and none of the players BFS rates were listed as out at its last update. <button class="ghost" onclick="BFS.refresh()">Try again</button></div>`;
 const by={},ide={};((PR&&PR.players)||[]).forEach(p=>{by[FL(p.n)+'|'+(p.t||'')]=p;if(!by[FL(p.n)])by[FL(p.n)]=p;if(p.e)ide[p.e]=p});
 const T=(D&&D.teams)||{},byN={};Object.keys(T).forEach(t=>byN[(T[t].n||'').toLowerCase()]=t);const q=(st.iq||'').toLowerCase();
 const rows=(r.injuries||[]).map(x=>{const id=T[String(x.id)]?String(x.id):byN[(x.displayName||'').toLowerCase()],m=T[id]||{n:x.displayName};
  return {id,m,n:x.displayName||m.n||'',L:(x.injuries||[]).map(i=>{const a=i.athlete||{},lk=((a.links||[]).map(l=>(l.href||'').match(/\/id\/(\d+)/)).find(Boolean)||[])[1]||a.id,p=ide[lk]||by[FL(a.displayName)+'|'+(m.ab||'')]||null,d=i.details||{};
   return {n:a.displayName||'',id:lk,pos:(a.position||{}).abbreviation||'',s:i.status||(i.type&&i.type.description)||'',w:[d.side&&!/not specified/i.test(d.side)?d.side:'',d.type,d.detail&&!/not specified/i.test(d.detail)?d.detail:''].filter(Boolean).join(' '),ret:d.returnDate,at:i.date,p}}).filter(i=>i.n)}}).filter(x=>x.L.length);
 const out=i=>/out|injured reserve|\bir\b|-day|suspen/i.test(i.s)&&!/day-to-day/i.test(i.s),all=rows.flatMap(t=>t.L.map(i=>({...i,t})));
 const top=all.filter(i=>i.p&&i.p.rk&&out(i)).sort((a,b)=>a.p.rk-b.p.rk).slice(0,10);
 const link=i=>i.id?`<a href="#p/${sport}/${E(i.id)}">${E(i.n)}</a>`:E(i.n),when=i=>i.ret&&new Date(i.ret)>Date.now()?new Date(i.ret+'T12:00').toLocaleDateString(undefined,{month:'short',day:'numeric'}):'';
 const F=rows.map(t=>({...t,L:t.L.filter(i=>!q||i.n.toLowerCase().includes(q)||t.n.toLowerCase().includes(q)).sort((a,b)=>((a.p||{}).rk||1e9)-((b.p||{}).rk||1e9))})).filter(t=>t.L.length).sort((a,b)=>a.n.localeCompare(b.n));
 setTimeout(()=>{const i=$('injq');if(i)i.oninput=()=>{st.iq=i.value;clearTimeout(st.iqt);st.iqt=setTimeout(()=>B.render.inj(sport).then(h=>{$('hubbody').innerHTML=h;const j=$('injq');if(j){j.focus();j.setSelectionRange(j.value.length,j.value.length)}}),250)}},0);
 return `${head(`${E(SP[sport].n)} injury report`,old?'Ranked players who were out at the last update · the number is where BFS ranks the player in the league':'Live from ESPN · the number is where BFS ranks the player in the league')}
 ${old?`<div class="panel">ESPN's live report did not load, so this is BFS's last check. <button class="ghost" onclick="BFS.refresh()">Try again</button></div>`:''} ${top.length&&!q?`<div class="panel"><h3>The biggest absences</h3><ol class="bmini prmini">${top.map(i=>`<li><a href="${i.id?`#p/${sport}/${E(i.id)}`:'#s/'+sport+'/pr'}">${lgo(i.t.m)}<span>${E(i.n)} <small>${E([i.pos,i.w,i.s,when(i)&&'back about '+when(i)].filter(Boolean).join(' · '))}</small></span><b>No. ${i.p.rk}</b></a></li>`).join('')}</ol><p class="bmut">The best players listed as out, by their place in <a href="#s/${sport}/pr">BFS's player rankings</a>.</p></div>`:''}
 <div class="bfilt"><input id="injq" class="find" type="search" placeholder="Find a player or team" autocomplete="off" aria-label="Find a player or team" value="${E(st.iq||'')}"><span class="bmut">${all.length} players listed</span></div>
 <div class="bgrid2">${F.map(t=>`<div class="panel"><h3>${lgo(t.m)} ${t.id?`<a href="#team/${sport}/${E(t.id)}">${E(t.n)}</a>`:E(t.n)} <small class="bmut">${t.L.length}</small></h3><div class="btw"><table class="bxt"><thead><tr><th>Player</th><th>Status</th><th>Injury</th><th title="ESPN's expected return">Back</th><th title="Where BFS ranks the player among everyone in the league">BFS rank</th></tr></thead><tbody>${t.L.map(i=>`<tr><td>${link(i)} <small class="bmut">${E(i.pos)}</small></td><td class="${out(i)?'bxl':''}">${E(i.s)}</td><td class="injw">${E(i.w||'–')}</td><td data-v="${E(i.ret||'')}">${E(when(i)||'–')}</td><td>${i.p&&i.p.rk||'–'}</td></tr>`).join('')}</tbody></table></div></div>`).join('')||'<div class="panel">Nobody matches that.</div>'}</div>`};

// ---------------------------------------------------------------- downloads: any table as a spreadsheet file, a team's games as a calendar file
const save=(name,text,type)=>{const a=document.createElement('a'),u=URL.createObjectURL(new Blob([text],{type}));a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)};
const csv=t=>[...t.rows].map(r=>[...r.cells].map(c=>{const x=c.cloneNode(true);x.querySelectorAll('.bch,.sm2,.tlx,svg,script,input').forEach(n=>n.remove());x.querySelectorAll('small').forEach(n=>{n.textContent=' ('+n.textContent.trim()+')'});let s=x.innerText!==undefined?x.textContent:'';s=s.replace(/\s+/g,' ').replace('−','-').trim();if(/^[=+@]/.test(s)&&isNaN(+s))s="'"+s;return /[",\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s}).join(',')).join('\r\n');
const icsT=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d+/,''),esc=s=>String(s).replace(/([,;\\])/g,'\\$1');
B.teamCal=async(sport,id)=>{const D=await B.data(sport),T=D.teams,m=T[id],now=Date.now(),L=[],seen=[];
 (D.next||[]).filter(g=>(g.h===id||g.a===id)&&new Date(g.date)>now).forEach(g=>{L.push([new Date(g.date),g.h,g.a,g.tv]);seen.push(+new Date(g.date))});
 (D.rest||[]).filter(r=>(r[1]===id||r[2]===id)&&dt(r[0])>now).forEach(r=>{const d=dt(r[0]);if(seen.some(x=>Math.abs(x-d)<432e5))return;L.push([new Date(Math.round(+d/3e5)*3e5),r[1],r[2]])});if(!L.length)return false;
 const len={nfl:3.25,ncaaf:3.5,mlb:3,nhl:2.75}[sport]||2.5;
 save(`${(nm(m)||'team').toLowerCase().replace(/[^a-z0-9]+/g,'-')}-games.ics`,['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//BFS//Games//EN',...L.sort((a,b)=>a[0]-b[0]).flatMap(([d,h,a,tv],i)=>['BEGIN:VEVENT',`UID:bfs-${sport}-${h}-${a}-${+d}@bfs`,`DTSTAMP:${icsT(new Date())}`,`DTSTART:${icsT(d)}`,`DTEND:${icsT(new Date(+d+len*36e5))}`,`SUMMARY:${esc(nm(T[a]||{ab:a})+' at '+nm(T[h]||{ab:h}))}`,...(tv?[`DESCRIPTION:${esc('TV: '+tv)}`]:[]),'END:VEVENT']),'END:VCALENDAR'].join('\r\n'),'text/calendar');return L.length};
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-csv],[data-cal]');if(!b)return;
 if(b.dataset.cal){const [s,t]=b.dataset.cal.split('|'),n=await B.teamCal(s,t);b.textContent=n?`${n} game${n===1?'':'s'} saved`:'No games to add yet';return}
 let x=b.closest('.bxtools')||b,t=null;while(x&&!t){x=x.nextElementSibling;t=x&&(x.matches('table')?x:x.querySelector('table'))}if(t){save(`bfs-${b.dataset.csv}-${new Date().toLocaleDateString('en-CA')}.csv`,'\ufeff'+csv(t),'text/csv');b.textContent='Saved'}});

// ---------------------------------------------------------------- answers for the search bot: "what are the Knicks' playoff odds?"
const q1=B.quickAnswer;B.quickAnswer=async q=>{try{if(/(playoff|postseason|make the playoffs|title|championship|super bowl|stanley cup|world series).*(odds|chance|probab|likely)|(odds|chance|probab|likely).*(playoff|postseason|title|championship|super bowl|stanley cup|world series)/i.test(q)){const lo=' '+q.toLowerCase().replace(/[’']s?\b/g,'').replace(/[^a-z0-9 ]/g,' ')+' ';
  for(const s of ODDS){const D=await B.data(s);if(!D||!(D.rest||[]).length)continue;const t=Object.keys(D.teams).find(t=>{const m=D.teams[t],a=(m.s||'').toLowerCase(),n=(m.n||'').toLowerCase();return a.length>2&&lo.includes(' '+a+' ')||n.length>4&&lo.includes(' '+n+' ')});if(!t)continue;
   const R=await base(s,D),x=R.teams[t],m=D.teams[t];return {html:`<p><b>${E(m.n)}</b> (${E(m.rec)}): <b>${pct(x.make)}</b> to make the playoffs and <b>${pct(x.title)}</b> to win the title, from 4,000 simulated seasons.</p><p class="m">Middle finish: ${s==='nhl'?`${x.mid} points`:`${Math.round(x.w)} wins`}. <a href="#s/${s}/odds">All ${E(SP[s].n)} odds, and play it out yourself</a></p>`,ok:true,intent:'odds',voiced:1}}}}catch(e){console.warn('BFS odds answer',e)}return q1?q1(q):null};
B.ODDS=ODDS;B.INJ=INJ;
})();

/* BFS motion (Dec 2026): the header that folds away while you read, the lights that slide under the sport and section you are on, numbers that count
   up and bars that grow the first time you see them, the light under the pointer on cards, and the reading line in a story.
   Everything here is extra: with it switched off (or "reduce motion" on) the page is complete and still. */
(()=>{
const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches,$=id=>document.getElementById(id),raf=requestAnimationFrame;
// ---- the light under the sport, the line under the section
function slide(bar,sel,cls,mode){if(!bar)return;const on=bar.querySelector(sel);let p=bar.querySelector('.'+cls);if(!on||!bar.offsetWidth){if(p)p.style.width='0';return}
 const x=on.offsetLeft,w=on.offsetWidth,first=!p;if(first){p=document.createElement('span');p.className=cls;p.setAttribute('aria-hidden','true');bar.prepend(p);const o=bar._was;p.style.transition='none';set(o||{x,w,y:on.offsetTop,h:on.offsetHeight});void p.offsetWidth;p.style.transition=''}
 function set(o){p.style.width=(mode?o.w-20:o.w)+'px';p.style.transform=`translate(${mode?o.x+10:o.x}px,${mode?0:o.y}px)`;if(!mode)p.style.height=o.h+'px'}
 const o={x,w,y:on.offsetTop,h:on.offsetHeight};bar._was=o;set(o)}
// (a label that changes width, when the site's own font arrives or its count does, moves the light with it)
const sized=new WeakSet(),ro='ResizeObserver' in window?new ResizeObserver(()=>lights()):null;
let q=0;const lights=()=>{if(q)return;q=raf(()=>{q=0;if(ro)for(const i of ['sportbar','subnav']){const b=$(i);if(b)b.querySelectorAll('a').forEach(a=>{if(!sized.has(a)){sized.add(a);ro.observe(a)}})}slide($('sportbar'),'a.on','navp');slide($('subnav'),'a.on','navu',1)})};
// ---- the header folds while you read down
let ly=0,acc=0;
function onScroll(){const y=Math.max(0,scrollY),d=y-ly;ly=y;acc=Math.sign(d)===Math.sign(acc)?acc+d:d;const b=document.body.classList;
 if(y<120)b.remove('hdrup');else if(acc>50&&!document.activeElement.closest('.top'))b.add('hdrup');else if(acc<-40)b.remove('hdrup');}
// ---- things that come alive the first time they are on screen
const seen=new WeakSet(),BAR='.awr .awb i,.bodds>span,.awbar>i,.bbar>i,.pbar>i,.ptot i,.prbar i',NUM='.prv,.awp,.pgsc,.bpw';
function num(el){const t=el.firstChild;if(!t||t.nodeType!==3||el.children.length>1)return;const s=t.nodeValue,m=s.match(/^(\s*[+\-−]?)(\d{1,3}(?:\.\d)?)(%?\s*)$/);if(!m)return;const to=+m[2],dp=(m[2].split('.')[1]||'').length,t0=performance.now();
 if(to<3)return;(function f(now){const k=Math.min(1,(now-t0)/650),e=1-Math.pow(1-k,3);if(!t.isConnected)return;t.nodeValue=k<1?m[1]+(to*e).toFixed(dp)+m[3]:s;if(k<1)raf(f)})(t0)}
const io='IntersectionObserver' in window?new IntersectionObserver(L=>{let n=0;for(const e of L){if(!e.isIntersecting)continue;const el=e.target;io.unobserve(el);if(calm())continue;
  if(el.matches(NUM))num(el);
  else if(el.matches(BAR))el.animate([{transform:'scaleX(0)',transformOrigin:'0 50%'},{transform:'none',transformOrigin:'0 50%'}],{duration:750,easing:'cubic-bezier(.2,.8,.2,1)',delay:Math.min(n++*30,240),fill:'backwards'});
  else el.animate([{opacity:0,transform:'translateY(18px)'},{opacity:1,transform:'none'}],{duration:460,easing:'cubic-bezier(.2,.8,.2,1)',delay:Math.min(n++*45,270),fill:'backwards'})}},{rootMargin:'0px 0px -6% 0px'}):null;
const UP='.panel,.nwrow,.plcard,.sg,.nsec,.bsech,.schip,.tmrow';
function wake(root){if(!io||calm())return;const h=innerHeight;root.querySelectorAll(UP).forEach(el=>{if(seen.has(el))return;seen.add(el);if(el.getBoundingClientRect().top>h*.98&&!el.parentElement.closest(UP))io.observe(el)});
 root.querySelectorAll(NUM+','+BAR).forEach(el=>{if(seen.has(el))return;seen.add(el);io.observe(el)});
 root.querySelectorAll('.plcard,a.sg,a.nlead,a.nsec,a.schip').forEach(el=>el.classList.add('lit'))}
let w=0;const wakeSoon=()=>{if(!w)w=setTimeout(()=>{w=0;const h=document.querySelector('main .pane:not([hidden])');if(h)wake(h);const o=$('bfsov');if(o&&!o.hidden){wake(o);line(o)}},60)};
// ---- the reading line over a story
function line(o){if(!o.classList.contains('story')&&!o.querySelector('.bart'))return;const b=o.querySelector('.bfsovbox');if(!b||b.querySelector('.bprog'))return;const p=document.createElement('div');p.className='bprog';b.prepend(p);
 const f=()=>{const s=o.scrollHeight>o.clientHeight+4?o:b,m=s.scrollHeight-s.clientHeight;p.style.transform=`scaleX(${m>0?Math.min(1,s.scrollTop/m):0})`};o.addEventListener('scroll',f,{passive:true});b.addEventListener('scroll',f,{passive:true});f()}
// ---- a score that changed since the last look turns over like the board at a ground: the old number falls away, the new one comes up
const TRUE=new WeakMap(),flip=(x,was)=>{const now=x.textContent;TRUE.set(x,now.trim());x.classList.add('bump');if(!x.animate){TRUE.delete(x);return}const t=x.firstChild;x.animate([{transform:'perspective(260px) rotateX(0)'},{transform:'perspective(260px) rotateX(-92deg)'}],{duration:190,easing:'ease-in'}).onfinish=()=>{if(t&&t.nodeType===3)t.nodeValue=now;TRUE.delete(x);x.animate([{transform:'perspective(260px) rotateX(92deg)'},{transform:'perspective(260px) rotateX(-8deg)',offset:.7},{transform:'none'}],{duration:330,easing:'ease-out'})};if(t&&t.nodeType===3&&!x.children.length)t.nodeValue=was};
const LAST={};function scores(root){root.querySelectorAll('a.sg[href],a.schip[href]').forEach(a=>{const k=a.className.split(' ')[0]+a.getAttribute('href'),S=[...a.querySelectorAll('.sgs,.scr em')],v=S.map(x=>TRUE.get(x)??x.textContent.trim()),o=LAST[k];if(o&&!calm())S.forEach((x,i)=>{if(o[i]!=null&&o[i]!==v[i]&&v[i]!=='')flip(x,o[i])});LAST[k]=v})}
const TILT='.plcard,.nsec,.nlead,.schip';let held=null;const level=c=>{c.classList.remove('tilt');held=null};
// ---- the real 3D object beside the lead story, a trophy, a page's title: one canvas for the whole site, lent to the biggest one in view, and only
// after everything else on the page has arrived, on a computer with power to spare. Otherwise the still picture stays
let D3=null,want3=0;const able=()=>{const n=navigator,c=n.connection||{};if(calm()||document.documentElement.classList.contains('lite')||c.saveData||/2g|3g/.test(c.effectiveType||'')||(n.deviceMemory||8)<8||!matchMedia('(hover:hover) and (min-width:900px)').matches)return false;return true};
const idle=f=>'requestIdleCallback' in window?requestIdleCallback(f,{timeout:4000}):setTimeout(f,900);
function object3(){clearTimeout(want3);if($('pgame')){D3&&D3.hide();return}want3=setTimeout(()=>{
  const o=$('bfsov'),L=[...((o&&!o.hidden?o:document.querySelector('main .pane:not([hidden])'))||document).querySelectorAll('.hob[data-ob]')].filter(x=>x.clientWidth>=150&&x.querySelector('img,svg'));if(!L.length){D3&&D3.hide();return}if(!able())return;
  const x=L.sort((a,b)=>b.clientWidth-a.clientWidth)[0];if(x.classList.contains('live'))return;idle(async()=>{try{D3??=await import('./web3d/object.js');if(x.isConnected&&x.offsetWidth)await D3.show(x,x.dataset.ob)}catch(e){}})},700)}
// ---- the title at the top of a page stands on a small stage: the ground of that sport behind it, its ball, puck or trophy at the right (the words
// and everything under them stay flat). Put on before the page is ever painted, so nothing moves
let KEPT=null;function stageTitle(){const p=document.querySelector('main .pane:not([hidden])');if(!p||!window.BFS||!BFS.hob)return;const d=p.querySelector('.bday,.vh:not(.hvh)');if(!d||d.dataset.stg||d.closest('.panel')||d.getBoundingClientRect().top-p.getBoundingClientRect().top>160)return;d.dataset.stg=1;
 const s=document.body.dataset.sport||'all',o=BFS.OBJ(s);d.classList.add('stg');d.classList.toggle('slim',document.body.dataset.tab==='scores'||/\/scores\b/.test(location.hash));d.style.setProperty('--hall',BFS.HALL(o));
 if(KEPT&&KEPT.o===o&&!KEPT.el.isConnected)d.append(KEPT.el);else d.insertAdjacentHTML('beforeend',BFS.hob(o,true));KEPT={o,el:d.querySelector(':scope>.hob')}}
// ---- a new page comes in from a step back
let page='';function enter(){stageTitle();const b=document.body.dataset,p=document.querySelector('main .pane:not([hidden])');if(!p)return;const k=[b.tab,b.sport,location.hash.split('/').slice(0,3).join('/')].join();if(k===page)return;const first=!page;page=k;if(first||calm()||!p.animate||document.documentElement.classList.contains('lite'))return;
 p.animate([{opacity:.0,transform:'perspective(1400px) translateY(10px) translateZ(-70px) rotateX(1.6deg)',transformOrigin:'50% 0'},{opacity:1,transform:'none',transformOrigin:'50% 0'}],{duration:300,easing:'cubic-bezier(.2,.8,.2,1)'})}
function start(){const main=$('main');if(!main)return;object3();enter();addEventListener('hashchange',()=>raf(enter));
 addEventListener('scroll',onScroll,{passive:true});addEventListener('resize',lights);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(lights);
 const mo=new MutationObserver(()=>{stageTitle();lights();wakeSoon();scores(main);object3()});mo.observe(main,{childList:true,subtree:true});new MutationObserver(()=>{stageTitle();object3()}).observe(main,{subtree:true,attributes:true,attributeFilter:['hidden']});const no=new MutationObserver(lights),bars=()=>['sportbar','subnav'].forEach(i=>{const b=$(i);if(b&&!b._ui){b._ui=1;no.observe(b,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden']})}});bars();
 new MutationObserver(()=>{raf(stageTitle);bars();lights();object3();document.body.classList.remove('hdrup');wakeSoon()}).observe(document.body,{attributes:true,attributeFilter:['data-tab','data-sport','class'].slice(0,2)});
 const ovo=new MutationObserver(()=>{if(!$('bfsov').hidden)D3&&D3.hide();object3()}),top=()=>{const o=$('bfsov');if(o&&!o._ui){o._ui=1;ovo.observe(o,{attributes:true,attributeFilter:['hidden']});if(!o.hidden)D3&&D3.hide()}};
 new MutationObserver(()=>{wakeSoon();top();object3()}).observe(document.body,{childList:true});top();document.addEventListener('click',e=>{if(e.target.closest('a[href^="#"]'))setTimeout(wakeSoon,120)});
 addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;const c=e.target.closest&&e.target.closest('.lit');if(c){const r=c.getBoundingClientRect();c.style.setProperty('--lx',e.clientX-r.left+'px');c.style.setProperty('--ly',e.clientY-r.top+'px');
   // cards lean toward the pointer, the small ones a little more than the big one; lists and tables never do
   if(!calm()&&c.matches(TILT)){const k=Math.min(1,320/r.width)*7;c.style.setProperty('--ry',((e.clientX-r.left)/r.width-.5)*k+'deg');c.style.setProperty('--rx',(.5-(e.clientY-r.top)/r.height)*k*.8+'deg');if(held!==c){if(held)level(held);held=c;c.classList.add('tilt')}}else if(held)level(held)}else if(held)level(held)},{passive:true});
 document.documentElement.addEventListener('pointerleave',()=>held&&level(held));
 document.addEventListener('pointerdown',e=>{const b=e.target.closest&&e.target.closest('.btn,.ghost');if(!b||calm()||b.disabled)return;const r=b.getBoundingClientRect(),d=2*Math.max(r.width,r.height),s=document.createElement('span');s.className='ripx';if(getComputedStyle(b).position==='static')b.style.position='relative';b.style.overflow='hidden';
  s.style.cssText=`width:${d}px;height:${d}px;left:${e.clientX-r.left-d/2}px;top:${e.clientY-r.top-d/2}px`;b.appendChild(s);setTimeout(()=>s.remove(),560)},{passive:true});
 bars();lights();wakeSoon()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>raf(start));else raf(start);
window.BFSUI={skel:()=>'<div class="bskel"><span>Loading</span><i></i><i></i><i></i><i></i><i></i></div>',wake:wakeSoon}})();
