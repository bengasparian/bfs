/* BFS Play, 3D: the five arcade games (Around the World, Penalty Shootout, Home Run Derby, Field Goal, Shootout) run in 3D
   (web3d/*.js, three.js) on any browser with WebGL2. The 3D code loads only when a game opens. Without WebGL2, or if the 3D
   game can't load, the 2D version of the same game plays instead (bfs_arcade.js). */
(function(){const A=window.BFSARC||{};const MOD={FT:'hoops',PK:'penalty',HR:'derby',FG:'fieldgoal',SO:'shootout',FD:'flappy',PS:'popshot',QB:'qbthrow',GK:'keeper'};
 const gl2=()=>{try{return !!document.createElement('canvas').getContext('webgl2')}catch(e){return false}};
 const none=(el,done)=>{el.innerHTML='<div class="a3load"><b>This game needs 3D graphics</b><small>Your browser does not support WebGL2. Try another browser or device.</small></div>';return {stop(){}}};
 for(const k in MOD){const twoD=A[k]||none;
  A[k]=function(el,done,hud){if(window.__bfs2d||!gl2())return twoD(el,done,hud);
   let stopped=false,fell=null;
   el.innerHTML='<div class="a3load"><i class="a3spin"></i><b>Loading the 3D arena</b><small>A few seconds the first time</small></div>';
   import('./web3d/'+MOD[k]+'.js').then(m=>{if(stopped)return;return m.start(el,(s,l)=>{if(!stopped)done(s,l)},hud)})
    .catch(err=>{console.warn('BFS 3D',err);if(stopped)return;if(window.__bfs3dCur)window.__bfs3dCur.stop();fell=twoD(el,done,hud)});
   return {stop(){stopped=true;if(window.__bfs3dCur)window.__bfs3dCur.stop();if(fell&&fell.stop)fell.stop()}}}}
 window.BFSARC=A})();
