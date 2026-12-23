/* BFS Play arcade: Around the World, Penalty Shootout, Home Run Derby, Field Goal, Shootout and Flappy Dunk. Each game is its
   own file (web3d/*.js, drawn with three.js) and loads only when you open it, so nothing here slows the rest of the site.
   A game that can't start says why and offers another try; it never leaves a blank screen. */
(function(){const MOD={FT:'hoops',PK:'penalty',HR:'derby',FG:'fieldgoal',SO:'shootout',FD:'flappy',DR:'football',BX:'boxing'};
 const gl2=()=>{try{const c=document.createElement('canvas'),x=c.getContext('webgl2');if(x){const e=x.getExtension('WEBGL_lose_context');if(e)e.loseContext()}return !!x}catch(e){return false}};
 const msg=(el,title,text,again)=>{el.innerHTML=`<div class="a3load"><b>${title}</b><small>${text}</small>${again?'<button type="button" class="btn">Try again</button>':''}</div>`;
  const b=el.querySelector('button');if(b)b.onclick=again};
 const A={};
 // starts web3d/<mod>.js in el (cfg: what the baseball club passes on)
 const open3d=window.BFS3D=function(mod,el,done,hud,cfg){let stopped=false;
  const run=()=>{if(mod!=='flappy'&&!gl2()){msg(el,'This game needs 3D graphics','Your browser has WebGL2 turned off or doesn\'t support it. Update the browser, or play it on another device.');return}
   el.innerHTML='<div class="a3load"><i class="a3spin"></i><b>Loading the arena</b><small>A few seconds the first time</small></div>';
   import('./web3d/'+mod+'.js').then(m=>stopped?0:m.start(el,(s,l,x)=>{if(!stopped)done(s,l,x)},hud,cfg))
    .catch(err=>{console.warn('BFS arcade',mod,err);if(stopped)return;if(window.__bfs3dCur)window.__bfs3dCur.stop();msg(el,'The game didn\'t load','Check your connection and give it another try.',run)})};
  run();return {stop(){stopped=true;if(window.__bfs3dCur)window.__bfs3dCur.stop()}}};
 for(const k in MOD)A[k]=(el,done,hud)=>open3d(MOD[k],el,(s,l)=>done(s,l),hud);
 window.BFSARC=A})();
