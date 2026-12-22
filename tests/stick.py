# the thumb stick with real touches: it shows, it follows the thumb, it is analog, it goes home, and a second finger can press a
# button while the first one steers. stick.py [football hoops ...]
import sys
from playwright.sync_api import sync_playwright
S='window.__bfs3dCur';bad=0
def ck(ok,t):
    global bad;bad+=not ok;print('OK ' if ok else 'BAD',t,flush=True)
G=sys.argv[1:] or ['football','baseball','shootout','penalty','fieldgoal','hoops']
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
    for g in G:
        for mode,vp in(('phone',{"width":390,"height":760}),('wide',{"width":780,"height":360})):
            cx=b.new_context(viewport=vp,has_touch=True,is_mobile=True);cx.set_default_timeout(30000);pg=cx.new_page();er=[];pg.on('pageerror',lambda e:er.append(str(e)))
            pg.goto(f"http://127.0.0.1:8790/tests/game.html?g={g}{'&user=0' if g=='baseball' else ''}&q=0");pg.wait_for_selector('.a3go');pg.tap('.a3go');pg.wait_for_function("!document.querySelector('.a3intro')");cd=cx.new_cdp_session(pg)
            T=lambda ty,pts:cd.send('Input.dispatchTouchEvent',{'type':ty,'touchPoints':[{'x':x,'y':y,'id':i} for i,x,y in pts]})
            if g=='football':
                pg.wait_for_selector('.m3plays:not([hidden])');pg.locator('.m3pl button').first.tap();pg.wait_for_function(f"{S}.state().phase=='pre'")
            pg.wait_for_selector('.a3jz.show',state='attached');r=pg.locator('.a3joy').bounding_box();cx_,cy=r['x']+r['width']/2,r['y']+r['height']/2;pads=pg.evaluate("[...document.querySelectorAll('.a3pad')].map(e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})")
            inside=r['x']>=0 and r['y']>=0 and r['x']+r['width']<=vp['width'] and r['y']+r['height']<=vp['height'];clear=all(q[0]>r['x']+r['width'] for q in pads);ck(inside and clear,f'{g} {mode}: the stick is on the screen, clear of the buttons')
            rd=lambda c:(pg.wait_for_function(f"(()=>{{const a={S}.axis();return {c}}})()",timeout=9000),pg.evaluate(f"{S}.axis()"))[1]
            T('touchStart',[(1,cx_,cy)]);T('touchMove',[(1,cx_+24,cy)]);a=rd('a.x>0');T('touchMove',[(1,cx_+60,cy)]);c=rd('a.x>.9');T('touchMove',[(1,cx_,cy-60)]);d=rd('a.y>.9')
            ck(.1<a['x']<.8 and c['x']>.98 and d['y']>.98 and abs(d['x'])<.05,f"{g} {mode}: half way {a['x']:.2f}, all the way {c['x']:.2f}, up {d['y']:.2f}")
            if g=='football':
                q=pads[0];T('touchMove',[(1,cx_+60,cy)]);rd('a.x>.9');T('touchStart',[(1,cx_+60,cy),(2,(q[0]+q[2])/2,(q[1]+q[3])/2)]);pg.wait_for_function(f"{S}.state().phase=='live'");x0=pg.evaluate(f"{S}.state().P.QB.x")
                run=pg.evaluate(f"!!{S}.state().P.play.run");pg.wait_for_function(f"{S}.state().P.t>.9||{S}.state().P.res");x=pg.evaluate(f"(()=>{{const P={S}.state().P;return (P.carrier||P.QB).x}})()");pg.screenshot(path=f'/tmp/bfs_tests/stick_{g}_{mode}.png');ck(run or x-x0>1.2,f'football {mode}: snapped with one thumb while the other ran {x-x0:.1f} yards right')
            else:pg.screenshot(path=f'/tmp/bfs_tests/stick_{g}_{mode}.png')
            T('touchEnd',[]);z=pg.evaluate(f"{S}.axis()");ck(z=={'x':0,'y':0} and not er,f'{g} {mode}: home again {er[:1]}');cx.close()
    b.close()
sys.exit(bad>0)
