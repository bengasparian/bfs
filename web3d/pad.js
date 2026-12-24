// Game controllers: Xbox, PlayStation and anything else a browser can read, in every game, in the menus round them and on the site's pages.
// A button does what a key of the keyboard does (it sends the game that key), so nothing a game knows about its keys has to be told twice; the
// left stick is read as it is, with everything between standing and running. Whatever was touched last (controller, keys, mouse, finger) decides
// which buttons the screen shows. Pulled out in the middle of a game, the game stops and waits. The buttons can be changed (the pause screen,
// Controls), and that is kept on the device.
//   poll()            reads the controllers; a running game calls it first thing in every frame, the page's own loop does it otherwise
//   axis()            the left stick, x right and y up, or null when nobody is using it
//   rumble(ms, how)   how: 0..1
const A=0,B=1,X=2,Y=3,LB=4,RB=5,LT=6,RT=7,VIEW=8,MENU=9,L3=10,R3=11,UP=12,DOWN=13,LEFT=14,RIGHT=15;
// what each button is in each game: [the key it stands for, what it does, the buttons]. A button can stand for two keys that are never wanted together
const RUN=['KeyQ','Sprint',[RT]],HOOPS=[['Space','Shoot, jump',[A]],['ShiftLeft','Crossover, steal',[X]],['KeyE','Pass',[B,RB]],['KeyF','Back him down, brace',[LT]],RUN];
export const GAMES={hoops:HOOPS,oneone:[['Space','Shoot, jump',[A,RT]],['ShiftLeft','Crossover, steal',[X,LT]]],
 hockey:[['Space','Shoot, check',[X]],['ShiftLeft','Pass, change player',[A]],['KeyF','Shield the puck, block a shot',[LT,LB]],RUN],
 soccer:[['Space','Shoot, tackle',[B]],['ShiftLeft','Pass, change player',[A]],['KeyE','Quick cut, slide',[X,RB]],['KeyF','Shield, contain',[LT,LB]],RUN],
 football:[['Space','Snap, juke, dive',[A]],['ShiftLeft','Change the play, dive, switch',[LT,VIEW]],['KeyF','Cover the ball, strip',[LB]],RUN,['Digit1','Receiver or play 1',[X]],['Digit2','Receiver or play 2',[Y]],['Digit3','Receiver or play 3',[B]],['Digit4','Receiver or play 4',[LB]],['Digit5','Receiver or play 5',[RB]]],
 baseball:[['Space','Swing, pitch, dive',[A,RT]],['ShiftLeft','Power swing',[X]],['KeyE','Change your swing',[Y]],['KeyF','Bunt (hold)',[LT]],['KeyR','Steal, infield in',[UP]],['KeyT','How the runners go',[DOWN]],['Digit1','Pitch 1',[X]],['Digit2','Pitch 2',[Y]],['Digit3','Pitch 3',[B]],['Digit4','Pitch 4',[LB]],['Digit5','Pitch 5',[RB]]],
 boxing:[['KeyJ','Jab',[X]],['KeyK','Right hand',[Y]],['KeyL','Hook',[A]],['KeyI','Uppercut',[B]],['Space','Block, get up',[RT]],['ShiftLeft','To the body (hold)',[LT]],['KeyF','Tie him up',[LB]],['KeyQ','Quick step',[RB]]],
 penalty:[['Space','Strike, dive',[A,RT]]],flappy:[['Space','Flap',[A,B,X,RT]]]};
const NAMES={xbox:['A','B','X','Y','LB','RB','LT','RT','View','Menu','LS','RS','↑','↓','←','→'],ps:['✕','○','□','△','L1','R1','L2','R2','Create','Options','L3','R3','↑','↓','←','→']};
const KEY='bfs_pad',read=()=>{try{const v=JSON.parse(localStorage.getItem(KEY));return v&&typeof v==='object'?v:{}}catch(e){return {}}};
const S0=read(),SET={vib:S0.vib!==0,dz:S0.dz??1,map:S0.map&&typeof S0.map==='object'?S0.map:{}},save=()=>{try{localStorage.setItem(KEY,JSON.stringify({vib:SET.vib?1:0,dz:SET.dz,map:SET.map}))}catch(e){}};
const DZ=[.10,.16,.24];
let on=false,pads=[],who=null,kind='xbox',was=[],sx=0,sy=0,rx=0,ry=0,held=new Map(),last=-1,raf=0,seen=0,dirWas='',rep=0,hint=null,catching=null,waiting=false,arrow='',inMenu=false,said=0,was_=null;
const game=()=>{const s=window.__bfs3dCur;return s&&s.alive?s:null},root=()=>document.body;
// ---------------------------------------------------------------- reading
const kindOf=id=>/054c|sony|dualshock|dualsense|playstation|wireless controller/i.test(id)&&!/xbox/i.test(id)?'ps':'xbox';
// a controller the browser does not know keeps its own order: the usual one for those numbers its face buttons 2, 3, 1, 4 and has the cross on axis 9
const ODD=[1,2,0,3,4,5,6,7,8,9,10,11];
function look(p){const std=p.mapping==='standard',v=[];for(let i=0;i<16;i++){const b=p.buttons[std||i>11?i:ODD[i]];v[i]=b?Math.max(b.value||0,b.pressed?1:0):0}
 if(!std&&p.axes.length>9){const h=p.axes[9];if(h>=-1&&h<=1){const k=Math.round((h+1)*3.5);if([7,0,1].includes(k))v[UP]=1;if([1,2,3].includes(k))v[RIGHT]=1;if([3,4,5].includes(k))v[DOWN]=1;if([5,6,7].includes(k))v[LEFT]=1}}
 const d=DZ[SET.dz]??.16,st=(x=0,y=0)=>{const l=Math.hypot(x,y);if(l<d)return [0,0];const m=Math.min(1,(l-d)/(.94-d));return [x/l*m,-y/l*m]};
 return {v,l:st(p.axes[0],p.axes[1]),r:st(p.axes[std?2:2],p.axes[std?3:5]??p.axes[3])}}
const send=(t,code)=>(document.activeElement&&/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)?window:root()).dispatchEvent(new KeyboardEvent(t,{code,key:code==='Space'?' ':code.startsWith('Digit')?code[5]:code.startsWith('Key')?code[3].toLowerCase():code.replace('ShiftLeft','Shift'),bubbles:true,cancelable:true}));
const mapOf=g=>(GAMES[g]||[]).map(([c,n,b])=>[c,n,(SET.map[g]&&SET.map[g][c])||b]);
export const keysFor=(g,i)=>mapOf(g).filter(([,,b])=>b.includes(i)).map(([c])=>c);
export const nameOf=i=>NAMES[kind][i]||'?';
export const glyph=i=>`<i class="pg ${kind} b${i}" aria-label="${nameOf(i)}">${nameOf(i)}</i>`;
const letGoAll=()=>{for(const [,L] of held)L.forEach(c=>send('keyup',c));held.clear()};
function live(v){if(on===v)return;on=v;document.documentElement.classList.toggle('padon',v);if(!v){letGoAll();sx=sy=0;document.querySelectorAll('.padf').forEach(e=>e.classList.remove('padf'))}relabel()}
export const active=()=>on;
export const axis=()=>on&&who&&!catching&&!inMenu?{x:sx,y:sy}:null;
// the right stick, for the skill moves
export const skill=()=>on&&who&&!catching&&!inMenu?{x:rx,y:ry}:null;
export function rumble(ms=60,how=.5){if(!on||!SET.vib||!who)return;const p=navigator.getGamepads&&navigator.getGamepads()[who.index],a=p&&p.vibrationActuator;try{if(a&&a.playEffect){const r=a.playEffect(a.type||'dual-rumble',{duration:Math.min(600,ms),strongMagnitude:Math.min(1,how),weakMagnitude:Math.min(1,how*.8+.1)});r&&r.catch&&r.catch(()=>{})}else if(p&&p.hapticActuators&&p.hapticActuators[0])p.hapticActuators[0].pulse(Math.min(1,how),ms)}catch(e){}}
export function poll(now=performance.now()){if(now-seen<4)return;seen=now;let L;try{L=[...(navigator.getGamepads?navigator.getGamepads():[])].filter(p=>p&&p.connected!==false&&p.buttons.length>=8)}catch(e){return}pads=L;if(!L.length){if(who){who=null;lost()}return}
 // the one being used: whichever of them moved last (two can be plugged in; either plays)
 let P=null;for(const p of L){const r=look(p),b=was[p.index]||{v:[],l:[0,0]},moved=r.v.some((x,i)=>x>.4&&!((b.v[i]||0)>.4))||Math.hypot(...r.l)>.35||Math.hypot(...r.r)>.35;r.p=p;r.prev=b.v;was[p.index]=r;if(moved&&(!who||who.index!==p.index||!on)){if(who&&who.index!==p.index)letGoAll();who={index:p.index,id:p.id};kind=kindOf(p.id);live(true)}if(who&&who.index===p.index)P=r}
 if(!who||!P){if(who){who=null;lost()}return}
 if(waiting){waiting=false;const s=game();if(s&&s.paused&&s.ui.querySelector('.a3pause h3'))s.ui.querySelector('.a3pause h3').textContent='Controller is back'}
 if(!on)return;const hit=[],up=[];for(let i=0;i<16;i++){const a=P.v[i]>.4,b=(P.prev[i]||0)>.4;if(a&&!b)hit.push(i);if(!a&&b)up.push(i)}[sx,sy]=P.l;[rx,ry]=P.r;
 if(catching){if(hit.length){const f=catching;catching=null;f(hit[0])}return}
 const s=game(),M=menu(s);inMenu=!!M;if(M){letGoAll();nav(M,hit,P,now,s)}else play(s,hit,up,P)}
// ---------------------------------------------------------------- in a game
function play(s,hit,up,P){const g=s.opt&&s.opt.game;if(hit.includes(MENU)){s.pause&&s.pause(true);return}
 for(const i of hit){if(i>=UP&&!keysFor(g,i).length){const c=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'][i-UP];held.set(i,[c]);send('keydown',c);continue}const L=keysFor(g,i);if(L.length){held.set(i,L);L.forEach(c=>send('keydown',c))}}
 for(const i of up){const L=held.get(i);if(L){held.delete(i);L.forEach(c=>send('keyup',c))}}
 // a push of the stick counts as one press of an arrow for what is done in steps
 const a=Math.hypot(sx,sy)>.6?Math.abs(sx)>Math.abs(sy)?sx>0?'ArrowRight':'ArrowLeft':sy>0?'ArrowUp':'ArrowDown':Math.hypot(sx,sy)<.4?'':arrow;if(a!==arrow){arrow=a;if(a&&s.onArrow)s.onArrow(a)}
 // the cross moves too
 if(!sx&&!sy){const v=P.v.map((x,i)=>i>=UP&&keysFor(g,i).length?0:x);sx=(v[RIGHT]>.4?1:0)-(v[LEFT]>.4?1:0);sy=(v[UP]>.4?1:0)-(v[DOWN]>.4?1:0);const l=Math.hypot(sx,sy);if(l>1){sx/=l;sy/=l}}
 dirWas='';if(!hint||!hint.isConnected||performance.now()-said>300)relabel()}
// ---------------------------------------------------------------- menus and pages
const vis=e=>{if(!e.offsetParent&&getComputedStyle(e).position!=='fixed')return false;const r=e.getBoundingClientRect();return r.width>4&&r.height>4&&!e.disabled&&getComputedStyle(e).visibility!=='hidden'};
function menu(s){if(s){for(const q of ['.a3pause','.a3intro','.lkp','.bbcard','.m3plays:not([hidden])'])for(const e of s.ui.querySelectorAll(q))if(vis(e)&&e.querySelector('button,select,input'))return e;return null}
 const c=document.querySelector('.cmdlg:not([hidden]),dialog[open]');if(c)return c;const o=document.getElementById('bfsov');if(o&&!o.hidden)return o;const g=document.getElementById('pgame');return g&&vis(g)&&g.querySelector('button')?g:document.body}
const CAN='button,a[href],select,input:not([type=hidden]),summary,[role=button],[role=tab],[tabindex="0"]';
const spots=M=>[...M.querySelectorAll(CAN)].filter(vis);
function focus(e,M){document.querySelectorAll('.padf').forEach(x=>x!==e&&x.classList.remove('padf'));if(!e)return;e.classList.add('padf');try{e.focus({preventScroll:true})}catch(x){}const r=e.getBoundingClientRect(),h=innerHeight;if(r.top<150||r.bottom>h-90)e.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})}
function go(M,d){const L=spots(M),c=M.querySelector('.padf');if(!L.length)return;if(!c||!vis(c)){focus(L.find(e=>e.matches('.a3go,.a3go2,.btn,.m3pl button'))||L.find(e=>e.getBoundingClientRect().top>=0)||L[0],M);return}
 const r=c.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=d==='left'||d==='right',q=d==='right'||d==='down'?1:-1;let best=null,b=1e9;
 for(const e of L){if(e===c||c.contains(e)&&!e.matches('button'))continue;const k=e.getBoundingClientRect(),ex=k.left+k.width/2,ey=k.top+k.height/2;
  // how far it is that way, edge to edge, and how far off the line
  const along=h?q*(ex-x):q*(ey-y),gap=h?(q>0?k.left-r.right:r.left-k.right):(q>0?k.top-r.bottom:r.top-k.bottom);if(along<=2||gap<-Math.min(h?r.width:r.height,h?k.width:k.height)*.6)continue;
  const off=h?Math.max(0,Math.max(k.top-r.bottom,r.top-k.bottom))+Math.abs(ey-y)*.25:Math.max(0,Math.max(k.left-r.right,r.left-k.right))+Math.abs(ex-x)*.25,s=Math.max(0,gap)+off*2.4+along*.12;if(s<b){b=s;best=e}}
 if(best)focus(best,M)}
// a screen that is written anew after every press: stay on the thing that was pressed
function back(M){if(!was_||M.querySelector('.padf'))return;const w=was_,L=spots(M);was_=null;const e=L.find(x=>w.t&&x.textContent.trim().slice(0,14)===w.t)||(document.body!==M&&!M.querySelector('.a3go')?null:M.querySelector('.a3go,.pgbtns .btn'))||L[Math.min(w.i,L.length-1)];if(e)focus(e,M)}
const step=(sel,d)=>{const L=[...document.querySelectorAll(sel)].filter(e=>e.offsetWidth),i=L.findIndex(e=>e.classList.contains('on'));if(L.length)L[(Math.max(0,i)+d+L.length)%L.length].click()};
function nav(M,hit,P,now,s){if(M.matches('.m3plays')&&hit.some(i=>keysFor('football',i).some(k=>k.startsWith('Digit')))){for(const i of hit)for(const k of keysFor('football',i))if(k.startsWith('Digit')){send('keydown',k);send('keyup',k)}return}
 if(hit.includes(MENU)&&s&&!s.paused&&!s.ui.querySelector('.a3intro')){s.pause(true);return}
 back(M);const c=M.querySelector('.padf')&&vis(M.querySelector('.padf'))?M.querySelector('.padf'):null,v=P.v,d=v[UP]>.4||P.l[1]>.55?'up':v[DOWN]>.4||P.l[1]<-.55?'down':v[LEFT]>.4||P.l[0]<-.55?'left':v[RIGHT]>.4||P.l[0]>.55?'right':'';
 if(!c&&M!==document.body){go(M,'down');dirWas=d;rep=now+380;if(!hint||now-said>400)relabel();if(M.matches('.a3pause')&&hit.includes(A)){const f=M.querySelector('.padf');if(f)f.click()}return}
 if(d){if(d!==dirWas||now>rep){rep=now+(d!==dirWas?380:120);if(c&&/left|right/.test(d)&&c.matches('select,input[type=range]')){const k=d==='right'?1:-1;if(c.tagName==='SELECT'){const n=c.selectedIndex+k;if(n>=0&&n<c.options.length){c.selectedIndex=n;c.dispatchEvent(new Event('change',{bubbles:true}))}}else{c.value=+c.value+k*(+c.step||1);c.dispatchEvent(new Event('input',{bubbles:true}));c.dispatchEvent(new Event('change',{bubbles:true}))}}else go(M,d)}}dirWas=d;
 if(hit.includes(A)){if(c){rumble(18,.25);if(c.matches('input:not([type=checkbox]):not([type=radio]):not([type=range])'))c.focus();else{was_={i:spots(M).indexOf(c),t:c.textContent.trim().slice(0,14),k:c.dataset.k||c.dataset.lv||c.id||''};c.click()}}else go(M,'down')}
 if(s&&s.paused&&(hit.includes(MENU)||hit.includes(B))){const b=M.querySelector('[data-pad=back]');if(b)b.click();else s.pause(false)}
 else if(hit.includes(B)){const b=M.querySelector('[data-pad=back],.bfsx,.cmdlgx,[data-close]');if(b&&vis(b))b.click();else if(M.matches('.a3intro')&&document.querySelector('#pgame .bfsx'))document.querySelector('#pgame .bfsx').click();else if(s)s.pause&&s.pause(true);else if(M===document.body){const g=document.querySelector('#pgame .bfsx');if(g)g.click()}}
 if(M===document.body){if(hit.includes(LB))step('#sportbar a',-1);if(hit.includes(RB))step('#sportbar a',1);if(hit.includes(LT))step('#subnav a:not(.snt)',-1);if(hit.includes(RT))step('#subnav a:not(.snt)',1)}
 if(Math.abs(ry)>.1){const o=M===document.body?document.scrollingElement:[M,M.querySelector('.bfsovbox'),M.querySelector('.lkb'),M.querySelector('.a3ibox')].find(e=>e&&e.scrollHeight>e.clientHeight+4)||M;o.scrollTop-=ry*24}
 if(!hint||!hint.isConnected||now-said>400)relabel()}
// ---------------------------------------------------------------- what the screen says
const ACT={Space:'act',ShiftLeft:'act2',KeyE:'act3',KeyF:'act4',KeyJ:'p1',KeyK:'p2',KeyL:'p3',KeyI:'p4'};
export function relabel(){const s=game(),U=s?s.ui:document.body;if(!on){if(hint){hint.remove();hint=null}document.querySelectorAll('[data-was]').forEach(e=>{e.innerHTML=e.dataset.was;delete e.dataset.was;e._g=null});return}
 const M=menu(s),g=s&&s.opt&&s.opt.game;let h;
 if(M)h=[[A,'Select'],...(M===document.body?[[LB,''],[RB,'Sport'],[LT,''],[RT,'Section']]:M.matches('.m3plays')?[[MENU,'Pause']]:[[B,s&&s.paused||!s?'Back':M.matches('.a3intro')?'Leave':'Pause']])].map(([i,t])=>glyph(i)+(t?`<span>${t}</span>`:'')).join('');
 else{const T=s._acts||{},done=new Set();h=mapOf(g).filter(([c])=>!c.startsWith('Digit')&&(!ACT[c]||s[ACT[c]]&&!s[ACT[c]].off)).map(([c,n,b])=>{const t=T[ACT[c]]&&!T[ACT[c]].off?T[ACT[c]].label:T[ACT[c]]?'':n.split(',')[0];if(!t||done.has(b[0]))return '';done.add(b[0]);return glyph(b[0])+`<span>${t[0]+t.slice(1).toLowerCase()}</span>`}).join('')+(s.skill?`<i class="pg rs">RS</i><span>${s.skillPad||'Moves'}</span>`:'')+glyph(MENU)+'<span>Pause</span>'}
 if(!hint||hint.parentNode!==U){hint&&hint.remove();hint=document.createElement('div');hint.className='padh';hint.setAttribute('aria-hidden','true');U.appendChild(hint)}
 said=performance.now();if(hint._h!==h+kind){hint._h=h+kind;hint.innerHTML=h}
 // numbers on the screen that stand for a key (a receiver, a play, a pitch) show the button instead
 if(s)for(const e of U.querySelectorAll('.a3keys'))if(g&&e._g!==kind+g){if(e.dataset.was==null)e.dataset.was=e.innerHTML;e._g=kind+g;e.innerHTML=mapOf(g).map(([,n,b])=>`<span>${glyph(b[0])}<i>${n}</i></span>`).join('')}
 if(s)for(const e of U.querySelectorAll('[data-code]')){const m=mapOf(g).find(([c])=>c===e.dataset.code);if(m){if(e.dataset.was==null)e.dataset.was=e.innerHTML;const n=glyph(m[2][0]);if(e._g!==n||!e.firstElementChild){e._g=n;e.innerHTML=n}}}}
// ---------------------------------------------------------------- the controls screen (from pause)
export const nevermind=()=>{catching=null};
export function controls(box,g,back){catching=null;const L=mapOf(g);box.innerHTML=`<h3>Controller</h3><p class="m3n">Pick a line, then press the button you want for it. The left stick moves, the right stick does the skill moves.</p><div class="padl">${L.map(([c,n,b],i)=>`<button type="button" class="padr" data-r="${i}"><span>${n}</span><em>${b.map(glyph).join('')}</em></button>`).join('')}</div>
 <div class="padl two"><button type="button" class="padr" data-o="vib"><span>Vibration</span><em>${SET.vib?'On':'Off'}</em></button><button type="button" class="padr" data-o="dz"><span>Stick dead zone</span><em>${['Small','Medium','Large'][SET.dz]}</em></button></div><div class="a3pbt"><button type="button" class="m3b" data-o="reset">Put the buttons back</button><button type="button" class="a3go2" data-pad="back">Done</button></div>`;
 box.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.pad){catching=null;back();return}if(b.dataset.o==='vib'){SET.vib=!SET.vib;save();rumble(120,.7)}else if(b.dataset.o==='dz')SET.dz=(SET.dz+1)%3;else if(b.dataset.o==='reset')delete SET.map[g];
  if(b.dataset.r!=null){const [c]=L[+b.dataset.r],em=b.querySelector('em');em.textContent='Press a button';b.classList.add('wait');catching=i=>{if(i!==MENU&&i<UP){const m=SET.map[g]||(SET.map[g]={});
    // a button does one thing: whoever had it gives it up, and gets the old one if he would be left with none
    const mine=(m[c]||L[+b.dataset.r][2]).slice();for(const [k,,q] of mapOf(g)){if(k===c||!q.includes(i)||sameAllowed(g,k,c))continue;const r=q.filter(z=>z!==i);m[k]=r.length?r:[mine[0]]}m[c]=[i];save()}controls(box,g,back);focus(box.querySelector(`[data-r="${b.dataset.r}"]`))};return}
  save();controls(box,g,back);const f=b.dataset.o&&box.querySelector(`[data-o="${b.dataset.o}"]`);if(f&&on)focus(f)}}
// in baseball a pitch and a swing may share a button: you never do both at once
const sameAllowed=(g,a,b)=>g==='baseball'&&a.startsWith('Digit')!==b.startsWith('Digit');
// ---------------------------------------------------------------- coming and going
// (the game stands still first: a shot being wound up must not go off because a plug came out)
function lost(){sx=sy=rx=ry=0;const s=game();if(on&&s&&!s.ui.querySelector('.a3intro')){waiting=true;s.pause&&s.pause(true,'Controller unplugged')}letGoAll();live(false)}
const tick=now=>{raf=0;poll(now);if(pads.length||who)raf=requestAnimationFrame(tick)},wake=()=>{if(!raf)raf=requestAnimationFrame(tick)};
let begun=false;export function begin(){if(begun)return;begun=true;addEventListener('gamepadconnected',wake);addEventListener('gamepaddisconnected',wake);
 // a key or a finger takes over at once (what this file sends itself is not trusted, so it is left out)
 for(const t of ['keydown','pointerdown'])addEventListener(t,e=>{if(e.isTrusted&&on&&!catching)live(false)},true);addEventListener('pointermove',e=>{if(e.isTrusted&&on&&e.pointerType==='mouse'&&Math.abs(e.movementX)+Math.abs(e.movementY)>6)live(false)},true);addEventListener('blur',letGoAll);wake();setTimeout(()=>{if(!raf&&navigator.getGamepads&&[...navigator.getGamepads()].some(Boolean))wake()},800)}
begin();
