// Every shader of a scene, built side by side by the graphics driver while the page goes on. (three.js has the same thing, compileAsync, but that one
// throws when somebody leaves while it waits.) alive(): still wanted?
export const built=(renderer,scene,camera,alive=()=>true)=>new Promise(ok=>{let L;const odd=[];scene.traverse(o=>{if(o.material&&!o.isMesh&&!o.isLine&&!o.isPoints&&!o.isSprite){odd.push([o,o.material]);o.material=undefined}});   // (a group may carry a stand-in with only a colour: nothing to build)
 try{L=[...renderer.compile(scene,camera)]}catch(e){console.warn('shaders',e);return ok(false)}finally{for(const [o,m] of odd)o.material=m}
 const look=()=>{if(!alive())return ok(false);L=L.filter(m=>{const p=renderer.properties.get(m).currentProgram;return p&&!p.isReady()});if(L.length)setTimeout(look,12);else ok(true)};setTimeout(look,12)});
