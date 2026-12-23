// Pause: P or Esc, the button in the corner, the menu button of a controller, or going to another tab. Everything stands still (the picture stays, the
// sound stops) until you come back. A match against somebody online can't stand still: the screen comes up but the game goes on behind it.
import {GAMES,controls,nameOf,nevermind} from './pad.js';
const KEYN={Space:'Space',ShiftLeft:'Shift',KeyE:'E',KeyJ:'J',KeyK:'K',KeyL:'L',KeyI:'I',KeyR:'R',KeyT:'T'};
export function pausing(S,o){const U=S.ui,g=S.opt.game,owed=[],still=[];let back_=null;S.paused=false;S.netted=()=>S.mode==='online'||!!S.opt.net;
 const box=()=>U.querySelector('.a3pause');
 const main=(d,why)=>{const b=d.firstChild,L=(GAMES[g]||[]).filter(([c])=>KEYN[c]),leave=document.querySelector('#pgame .bfsx');b.onclick=null;b.innerHTML=`<h3>${why||'Paused'}</h3>${S.netted()?'<p class="m3n">Your opponent is still playing: an online game can\'t stop.</p>':''}
  <div class="a3pbt"><button type="button" class="a3go2" data-p="go" data-pad="back">Resume</button><button type="button" class="m3b" data-p="snd">Sound: ${o.sound?'on':'off'}</button>${g?'<button type="button" class="m3b" data-p="pad">Controller</button>':''}${leave?'<button type="button" class="m3b" data-p="quit">Leave the game</button>':''}</div>
  ${S.touch||!L.length?'':`<div class="a3keys"><span><kbd>← ↑ ↓ →</kbd><i>Move, aim</i></span>${L.map(([c,n])=>`<span><kbd>${KEYN[c]}</kbd><i>${n}</i></span>`).join('')}<span><kbd>P</kbd><i>Pause</i></span></div>`}`;
  b.onclick=e=>{const p=e.target.closest('[data-p]');if(!p)return;const k=p.dataset.p;if(k==='go')S.pause(false);else if(k==='snd'){S.sound(!o.sound);main(d,why)}else if(k==='pad')controls(b,g,()=>main(d,why));else if(k==='quit')leave.click()}};
 S.pause=(v=true,why='')=>{if(!S.alive)return;const p=box();if(!v){nevermind();if(p){p.remove();for(const e of still.splice(0))e.inert=false;const k=back_;back_=null;try{(k&&k.isConnected&&k!==document.body?k:S.renderer.domElement).focus({preventScroll:true})}catch(e){}}if(!S.paused)return;S.paused=false;o.hush(false);
   // what was let go of while the game stood still is let go of now
   for(const c of owed.splice(0))c?dispatchEvent(new KeyboardEvent('keyup',{code:c})):o.kb();return}
  if(p||!g)return;S.paused=true;if(!S.netted())o.hush(true);const d=document.createElement('div');d.className='a3pause';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label','Paused');back_=document.activeElement;d.innerHTML='<div class="a3ibox"></div>';for(const t of ['pointerdown','click'])d.addEventListener(t,e=>e.stopPropagation());U.appendChild(d);main(d,why);
   // nothing behind it can be reached with Tab or read out, except the controller's hints (the X in the bar above still leaves)
   for(const e of U.children)if(e!==d&&!e.inert&&!e.matches('.padh')){e.inert=true;still.push(e)}const f=d.querySelector('[data-p=go]');try{f.focus({preventScroll:true})}catch(e){}};
 const kd=e=>{if(!S.alive||e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test((e.target||{}).tagName||''))return;const t=e.code==='KeyP'||e.code==='Escape';if(S.paused){if(t&&!e.repeat){e.preventDefault();S.pause(false)}e.stopImmediatePropagation()}else if(t&&!e.repeat&&g&&!U.querySelector('.a3intro')){e.preventDefault();S.pause(true)}};
 const ku=e=>{if(S.paused&&!S.netted()&&e.code){owed.push(e.code);e.stopImmediatePropagation()}},can=()=>S.alive&&!S.paused&&!S.netted()&&S.onFrame&&!U.querySelector('.a3intro')&&!window.__bfs3dAuto,
   bl=e=>{if(e.target!==window)return;if(can())S.pause(true);if(S.paused&&!S.netted()){owed.push('');e.stopImmediatePropagation()}};
 // another tab or another app over the game: it waits
 const vis=()=>{if(document.hidden&&can())S.pause(true)};
 addEventListener('keydown',kd,true);addEventListener('keyup',ku,true);addEventListener('blur',bl,true);document.addEventListener('visibilitychange',vis);
 S._unpause=()=>{nevermind();for(const e of still.splice(0))e.inert=false;removeEventListener('keydown',kd,true);removeEventListener('keyup',ku,true);removeEventListener('blur',bl,true);document.removeEventListener('visibilitychange',vis);if(S.paused){S.paused=false;o.hush(false)}}}
