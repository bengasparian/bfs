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
const UP='.panel,.nwrow,.plcard,.sitem,.sg,.nsec,.cmpost,.bsech,.schip,.tmrow';
function wake(root){if(!io||calm())return;const h=innerHeight;root.querySelectorAll(UP).forEach(el=>{if(seen.has(el))return;seen.add(el);if(el.getBoundingClientRect().top>h*.98&&!el.parentElement.closest(UP))io.observe(el)});
 root.querySelectorAll(NUM+','+BAR).forEach(el=>{if(seen.has(el))return;seen.add(el);io.observe(el)});
 root.querySelectorAll('.plcard,a.sg,a.nlead,a.nsec,.sitem').forEach(el=>el.classList.add('lit'))}
let w=0;const wakeSoon=()=>{if(!w)w=setTimeout(()=>{w=0;const h=document.querySelector('main .pane:not([hidden])');if(h)wake(h);const o=$('bfsov');if(o&&!o.hidden){wake(o);line(o)}},60)};
// ---- the reading line over a story
function line(o){if(!o.classList.contains('story')&&!o.querySelector('.bart'))return;const b=o.querySelector('.bfsovbox');if(!b||b.querySelector('.bprog'))return;const p=document.createElement('div');p.className='bprog';b.prepend(p);
 const f=()=>{const s=o.scrollHeight>o.clientHeight+4?o:b,m=s.scrollHeight-s.clientHeight;p.style.transform=`scaleX(${m>0?Math.min(1,s.scrollTop/m):0})`};o.addEventListener('scroll',f,{passive:true});b.addEventListener('scroll',f,{passive:true});f()}
// ---- a score that changed since the last look
const LAST={};function scores(root){root.querySelectorAll('a.sg[href],a.schip[href]').forEach(a=>{const k=a.className.split(' ')[0]+a.getAttribute('href'),S=[...a.querySelectorAll('.sgs,.scr em')],v=S.map(x=>x.textContent.trim()),o=LAST[k];if(o&&!calm())S.forEach((x,i)=>{if(o[i]!=null&&o[i]!==v[i]&&v[i]!=='')x.classList.add('bump')});LAST[k]=v})}
function start(){const main=$('main');if(!main)return;
 addEventListener('scroll',onScroll,{passive:true});addEventListener('resize',lights);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(lights);
 const mo=new MutationObserver(()=>{lights();wakeSoon();scores(main)});mo.observe(main,{childList:true,subtree:true});const no=new MutationObserver(lights),bars=()=>['sportbar','subnav'].forEach(i=>{const b=$(i);if(b&&!b._ui){b._ui=1;no.observe(b,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden']})}});bars();
 new MutationObserver(()=>{bars();lights();document.body.classList.remove('hdrup');wakeSoon()}).observe(document.body,{attributes:true,attributeFilter:['data-tab','data-sport','class'].slice(0,2)});
 new MutationObserver(wakeSoon).observe(document.body,{childList:true});document.addEventListener('click',e=>{if(e.target.closest('a[href^="#"]'))setTimeout(wakeSoon,120)});
 addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;const c=e.target.closest&&e.target.closest('.lit');if(c){const r=c.getBoundingClientRect();c.style.setProperty('--lx',e.clientX-r.left+'px');c.style.setProperty('--ly',e.clientY-r.top+'px')}},{passive:true});
 document.addEventListener('pointerdown',e=>{const b=e.target.closest&&e.target.closest('.btn,.ghost');if(!b||calm()||b.disabled)return;const r=b.getBoundingClientRect(),d=2*Math.max(r.width,r.height),s=document.createElement('span');s.className='ripx';if(getComputedStyle(b).position==='static')b.style.position='relative';b.style.overflow='hidden';
  s.style.cssText=`width:${d}px;height:${d}px;left:${e.clientX-r.left-d/2}px;top:${e.clientY-r.top-d/2}px`;b.appendChild(s);setTimeout(()=>s.remove(),560)},{passive:true});
 bars();lights();wakeSoon()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>raf(start));else raf(start);
window.BFSUI={skel:()=>'<div class="bskel"><span>Loading</span><i></i><i></i><i></i><i></i><i></i></div>',wake:wakeSoon}})();
