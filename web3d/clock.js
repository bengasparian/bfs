// One clock for every game's rules and physics: they move in steps of exactly the same size on every screen (30, 60, 120 or 144 pictures
// a second), so the same play always ends the same way. What is drawn between two steps is drawn part of the way between them, so
// it is smooth on a fast screen too. (tests/clock_sim.mjs plays the same match at five frame rates and wants the same result.)
export function clock(H=1/60,axes=['x','y','z']){let left=0,shown=[];const was=new Map(),K={
 // run every step that is due. step(H,first): first is true once a frame, for things that were pressed. bodies(): everything that moves
 run(dt,step,bodies){K.hide();left+=dt;let n=0;while(left>=H-1e-7){left-=H;if(left<H-1e-7&&bodies){was.clear();for(const b of bodies())if(b)was.set(b,axes.map(a=>b[a]))}step(H,!n);if(++n>7){left=0;break}}return n},
 // put everybody where he is at this instant, for drawing; hide() puts the real places back before the rules look at them again. Somebody the
 // drawing itself has moved in between (a fallen man physics has carried, one getting up) stays where it put him
 show(){const u=1-Math.max(0,Math.min(1,left/H));shown=[];for(const [b,w] of was){let d=0;axes.forEach((a,i)=>{if(typeof w[i]==='number')d+=(b[a]-w[i])**2});if(!(d<1.4))continue;/* (he was put somewhere else: no gliding across the field) */shown.push([b,axes.map(a=>b[a])]);axes.forEach((a,i)=>{if(typeof w[i]==='number'&&typeof b[a]==='number')b[a]-=(b[a]-w[i])*u});shown[shown.length-1].push(axes.map(a=>b[a]))}},
 hide(){for(const [b,c,d] of shown)axes.forEach((a,i)=>{if(typeof c[i]==='number'&&b[a]===d[i])b[a]=c[i]});shown=[]}};return K}
