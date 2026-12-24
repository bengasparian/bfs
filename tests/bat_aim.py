# the bat goes where the mouse is: the marker sits under the pointer, a click swings there, a click on the ball at the right
# moment hits it, and there is real time between pitches. bat_aim.py
import sys
from playwright.sync_api import sync_playwright
S='window.__bfs3dCur';bad=0
def ck(ok,t):
    global bad;bad+=not ok;print('OK ' if ok else 'BAD',t)
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]);pg=b.new_page(viewport={'width':900,'height':560});er=[];pg.on('pageerror',lambda e:er.append(str(e)))
    pg.goto("http://127.0.0.1:8790/tests/game.html?g=baseball&user=0&q=0");pg.wait_for_selector('.a3go',timeout=28000);pg.keyboard.press('Enter');pg.wait_for_function(f"{S}.state().phase=='wait'&&{S}.renderer.domElement.style.opacity==='1'&&{S}.t>0")   # (when the picture is there)
    ph=lambda x,t=30000:pg.wait_for_function(f"{S}.state().phase=='{x}'",timeout=t)
    pg.wait_for_timeout(600)
    for x,y in((450,330),(520,300),(400,380)):
        pg.mouse.move(x,y);pg.wait_for_timeout(250);r=pg.evaluate(f"(()=>{{const q={S}.screen({S}.state().ring);return [q.x,q.y]}})()");ck(abs(r[0]-x)<4 and abs(r[1]-y)<4,f'marker under the pointer at {x},{y}: {r[0]:.0f},{r[1]:.0f}')
    pg.screenshot(path='/tmp/bfs_tests/bat_aim.png')
    hits=0;gaps=[];last=None
    for k in range(2):                      # take a pitch, then swing at one
        ph('pitch');now=pg.evaluate(f"{S}.t")
        if last is not None:gaps.append(now-last)
        if k==0:pg.wait_for_function(f"{S}.state().phase=='res'",timeout=20000);last=pg.evaluate(f"{S}.t");continue
        q=pg.evaluate(f"(()=>{{const s={S}.state(),q={S}.screen(s.cross());return [q.x,q.y]}})()");pg.mouse.move(q[0],q[1]);pg.wait_for_function(f"{S}.state().pt.t>{S}.state().pt.T-.17",timeout=20000);pg.mouse.down();pg.mouse.up();pg.screenshot(path='/tmp/bfs_tests/bat_aim2.png')
        pg.wait_for_function(f"{S}.state().sw&&{S}.state().sw.done",timeout=9000);s=pg.evaluate(f"(()=>{{const s={S}.state();return {{dx:s.sw.dx,dy:s.sw.dy,c:!!s.sw.c,e:s.sw.at-s.pt.T}}}})()");hits+=s['c'];ck(abs(s['dx'])<.06 and abs(s['dy'])<.08,f"the swing went where the click was (off by {s['dx']:.2f},{s['dy']:.2f}), {s['e']*1000:.0f} ms, contact {s['c']}")
    ck(hits>=1,f'{hits} hit');ck(all(g>3.6 for g in gaps),f'seconds from a result to the next delivery: {[round(g,1) for g in gaps]}');ck(not er,er[:2]);b.close()
sys.exit(bad>0)
