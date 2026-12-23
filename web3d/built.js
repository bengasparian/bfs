// Every shader of a scene, built side by side by the graphics driver while the page goes on. (three.js has the same thing, compileAsync, but that one
// throws when somebody leaves while it waits.) alive(): still wanted?
export const built=(renderer,scene,camera,alive=()=>true)=>new Promise(ok=>{let L;try{L=[...renderer.compile(scene,camera)]}catch(e){return ok(false)}
 const look=()=>{if(!alive())return ok(false);L=L.filter(m=>{const p=renderer.properties.get(m).currentProgram;return p&&!p.isReady()});if(L.length)setTimeout(look,12);else ok(true)};setTimeout(look,12)});
