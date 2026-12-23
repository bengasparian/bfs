// Keeps every game smooth on every device by itself. There are two ways to draw: 'full' (the lens, glow and reflections, for computers) and
// 'direct' (straight to the screen, for phones and weak chips). Which one is chosen before a game appears and never changes while it is on,
// because that would rebuild every shader and freeze the picture. While a game is on, only things that cost nothing to change are changed:
// how many pixels, the extra passes, how often shadows are redrawn, how many people sit in the stands. None of it touches the rules or the
// physics (those run on clock.js).
const FULL=[ // from the best down: the extras go first, the sharpness of the men last
 {res:1,ao:1,dof:1,bloom:1,mir:1,sh:1,crowd:1},{res:1,ao:1,dof:1,bloom:1,mir:0,sh:1,crowd:1},{res:1,ao:1,dof:0,bloom:1,mir:0,sh:1,crowd:1},{res:1,ao:1,dof:0,bloom:0,mir:0,sh:2,crowd:.9},
 {res:1,ao:0,dof:0,bloom:0,mir:0,sh:2,crowd:.8},{res:.9,ao:0,dof:0,bloom:0,mir:0,sh:2,crowd:.75},{res:.8,ao:0,dof:0,bloom:0,mir:0,sh:3,crowd:.7},{res:.66,ao:0,dof:0,bloom:0,mir:0,sh:3,crowd:.6}];
const DIRECT=[{res:1,sh:1,crowd:1},{res:.85,sh:1,crowd:.9},{res:.72,sh:2,crowd:.75},{res:.6,sh:2,crowd:.75},{res:.5,sh:3,crowd:.7},{res:.42,sh:3,crowd:.65}];
const KEY='bfs3dl',read=()=>{try{const v=JSON.parse(localStorage.getItem(KEY));return v&&typeof v==='object'?v:{}}catch(e){return {}}};
// what the graphics chip is called says roughly what it can do: a first guess, put right within seconds by measuring
export const guess=(gl,low)=>{let n='';try{const e=gl.getExtension('WEBGL_debug_renderer_info');n=e?String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)):''}catch(e){}return low?1:/SwiftShader|Basic Render|llvmpipe/i.test(n)?9:/Intel(?!.*Arc)|Iris|UHD|Radeon\(TM\) (Vega|Graphics)|Mali|Adreno|PowerVR/i.test(n)?3:0};
// before anything is drawn: which of the two ways. fix (tests): 0 the lowest of all, 1 direct at its best, 2 full at its best
export function choose(low,fix){if(fix!=null)return fix>=2?'full':'direct';const v=read();return low?'direct':v.p==='direct'&&!again(v)?'direct':'full'}
// a computer that once could not hold the full look (hot, on battery, busy) gets another try after two days, and after twice as long each time
export const again=v=>v.p==='direct'&&(!v.at||Date.now()-v.at>1728e5*2**Math.min(4,(v.n||1)-1));
export function quality(S,{pipe,low,fix,gl,apply}){const L=pipe==='full'?FULL:DIRECT,v=read(),st=v.p===pipe&&v.l>=0?v.l:guess(gl,low);
 let lv=fix!=null?(fix===0?L.length-1:0):Math.min(L.length-1,Math.max(0,st|0)),cpu=0,n=0,sum=0,js=0,skip=.4,good=0,bad=0,age=0,upAt=-99,wait=40,cap=-1,capT=0;
 const save=()=>{if(fix==null)try{localStorage.setItem(KEY,JSON.stringify(pipe==='full'&&lv>=L.length-1?{p:'direct',l:1,at:Date.now(),n:(v.n||0)+1}:{p:pipe,l:lv,...(v.n?{n:v.n,...(pipe==='direct'?{at:v.at||Date.now()}:{})}:pipe==='direct'&&!low?{at:Date.now(),n:1}:{})}))}catch(e){}},put=()=>{const q={...L[lv],pipe,lv,cpu};q.sh=Math.max(q.sh,1+cpu);if(cpu)q.mir=0;apply(q);skip=.25;n=sum=js=good=0};
 const Qy={get lv(){return lv},get steps(){return L.length},get cpu(){return cpu},put,set(i){lv=Math.max(0,Math.min(L.length-1,i));put()},
  // before the curtain goes up: draws a few frames and waits for the graphics chip to finish them, which gives its real speed (the screen's own
 // 60 a second hides it), then goes to the best step it can hold with a third to spare for the busy moments
 tune(draw,done,want=.0125){if(fix!=null)return;const seen={},cost=i=>{if(seen[i]!=null)return seen[i];lv=i;put();draw();done();const t=performance.now();for(let k=0;k<3;k++)draw();done();return seen[i]=(performance.now()-t)/3000};
  let i=lv,c=cost(i);if(c>want){while(c>want&&i<L.length-1){const j=Math.min(L.length-1,i+(c>want*1.9?2:1)),d=cost(j);if(d>c*.93)break;/* (fewer pixels did not help: the processor is what is slow) */i=j;c=d}}else while(i>0&&cost(i-1)<=want)i--;if(i!==lv){lv=i;put()}cap=i-1;capT=wait;save()},
 // once a frame: raw is how long the last one took, busy how much of it the processor worked (seconds)
  tick(raw,busy){if(fix!=null||raw>.4)return;age+=raw;if(skip>0){skip-=raw;return}n++;sum+=raw;js+=busy;if(sum<.7||n<6)return;const a=sum/n,j=js/n;n=sum=js=0;
   if(a>.0190){good=0;if(++bad<2&&a<.03)return;bad=0;if(j>a*.62&&cpu<2){cpu++;put();return}   // the processor is what is slow: fewer pixels would not help
    if(lv<L.length-1){if(age-upAt<9){cap=lv;capT=age+wait;wait=Math.min(300,wait*2)}lv=Math.min(L.length-1,lv+(a>.034?2:1));put();save()}}
   else if(a<.0176){bad=0;good++;if(good>=20&&lv>0&&!(lv-1<=cap&&age<capT)){lv--;upAt=age;put();save()}}else good=bad=0}};return Qy}
