"""Three on three end to end: a whole season game by the test brain, the after-game page, and the three buttons on a phone and with keys."""
import sys
from playwright.sync_api import sync_playwright
A=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"];bad=0
def ok(n,c,x=''):
    global bad;print('OK  ' if c else 'BAD ',n,x,flush=True);bad+=not c
U="http://127.0.0.1:8790/tests/game.html?g=hoops&k=season&q=0"
READY="window.__bfs3dCur&&__bfs3dCur.state&&__bfs3dCur.state().g&&__bfs3dCur.state().g.P"
with sync_playwright() as p:
    b=p.chromium.launch(args=A)
    if 'game' not in sys.argv:
        for W,H,touch in ((390,780,1),(844,390,1),(1280,720,0)):
            pg=b.new_page(viewport=dict(width=W,height=H));er=[];pg.on("pageerror",lambda e:er.append(str(e)[:200]))
            if touch:pg.add_init_script("window.__bfs3dTouch=true")
            pg.goto(U);pg.wait_for_function(READY,timeout=90000);pg.wait_for_function("__bfs3dCur.state().g.live",timeout=60000);G="__bfs3dCur.state().g"
            if touch:
                R=pg.evaluate("[...document.querySelectorAll('.a3pads button,.a3pad')].filter(e=>e.offsetWidth).map(e=>{const r=e.getBoundingClientRect();return [e.textContent.trim(),r.left,r.top,r.right,r.bottom].map(x=>typeof x==='number'?Math.round(x):x)})")
                ok(f'{W}x{H} three buttons on screen',len(R)>=3 and all(r[1]>=0 and r[2]>=0 and r[3]<=W and r[4]<=H for r in R),R)
                ok(f'{W}x{H} no buttons overlap',all(x[3]<=y[1] or y[3]<=x[1] or x[4]<=y[2] or y[4]<=x[2] for i,x in enumerate(R) for y in R[i+1:]))
            pg.screenshot(path=f'/tmp/bfs_tests/trio_{W}.png')
            if not touch:
                pg.keyboard.press('KeyE');pg.wait_for_function(G+".me!==0||"+G+".mode==='pass'",timeout=30000);ok('E passes',1)
                pg.wait_for_function(G+".mode!=='pass'",timeout=30000)
                if pg.evaluate(G+".turn===0&&"+G+".mode==='ball'"):
                    pg.keyboard.down('Space');pg.wait_for_function(G+".shot",timeout=30000);pg.wait_for_timeout(500);pg.keyboard.up('Space');ok('Space shoots',1)
            ok(f'{W}x{H} no errors',not er,er[:2]);pg.close()
    if 'pads' not in sys.argv:
        pg=b.new_page(viewport=dict(width=320,height=300));er=[];pg.on("pageerror",lambda e:er.append(str(e)[:300]));pg.add_init_script("window.__bfs3dFast=24;window.__bfs3dSecs=%s"%(sys.argv[2] if len(sys.argv)>2 else 60));pg.goto(U+"&auto=1");pg.wait_for_function(READY,timeout=90000)
        try:
            pg.wait_for_function("document.querySelector('.a3intro')&&/reb|rebounds/i.test(document.querySelector('.a3intro').textContent)||window.__bfsDone",timeout=300000);ok('a whole game ends on the after-game page',1)
        except Exception as e: ok('a whole game ends on the after-game page',0,pg.evaluate("JSON.stringify([__bfs3dCur.state().phase,__bfs3dCur.state().s,__bfs3dCur.state().g&&__bfs3dCur.state().g.T])"))
        pg.set_viewport_size(dict(width=390,height=780));pg.wait_for_timeout(800);pg.screenshot(path='/tmp/bfs_tests/trio_end.png');print(pg.evaluate("document.querySelector('.a3intro')?.textContent.slice(0,500)"));ok('no errors',not er,er[:2])
    b.close()
print('BAD:',bad);sys.exit(bool(bad))
