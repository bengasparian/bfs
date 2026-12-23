# Ten games one after another in the same tab, each played for a few seconds and closed: what is left behind afterwards must not grow.
#   python tests/ten.py [rounds, default 1]    needs local.html on port 8790
# After every game the page is asked to throw away what nobody needs, then counted: memory in use, players still on the list, 3D canvases.
import sys,os
from playwright.sync_api import sync_playwright
L=['bx','ft','pk','so','dr','bb','fd','ft','dr','so']*(int(sys.argv[1]) if len(sys.argv)>1 else 1);R=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-precise-memory-info'] if os.name=='nt' else ['--enable-precise-memory-info']);cx=b.new_context(viewport={'width':1100,'height':700},service_workers='block');pg=cx.new_page();er=[];pg.on('pageerror',lambda e:er.append(str(e)[:200]))
    pg.route('**/*',lambda r:r.continue_() if '127.0.0.1' in r.request.url else r.abort());c=cx.new_cdp_session(pg);pg.goto('http://127.0.0.1:8790/local.html#s/play');pg.wait_for_function('window.BFSPLAY');pg.wait_for_timeout(2500)
    pg.evaluate("window.__bfs3dAuto=2")
    for g in L:
        pg.evaluate(f"BFSPLAY.openGame('{g}')");pg.wait_for_function("!!(window.__bfs3dCur&&window.__bfs3dCur.onFrame||document.querySelector('.a3go,.bcq'))",timeout=60000);pg.evaluate("document.querySelector('.a3go')?.click()")
        if g=='bb':pg.click('[data-q="b:7"]');pg.click('[data-q=go]')
        pg.wait_for_function('!!(window.__bfs3dCur&&window.__bfs3dCur.t>5)',timeout=60000);pg.evaluate("document.querySelector('#pgame .bfsx').click()")
        pg.wait_for_timeout(1700)
        for _ in range(3):c.send('HeapProfiler.collectGarbage')
        d=c.send('Memory.getDOMCounters');h=c.send('Runtime.getHeapUsage')['usedSize']/1e6;n,cv,cur=pg.evaluate("async()=>[(await import('/web3d/core.js')).crewSize(),document.querySelectorAll('canvas').length,!!window.__bfs3dCur]")
        R.append((g,h,n,d['nodes'],d['jsEventListeners']));print(f"{g}: {h:.0f} MB, players left {n}, canvases {cv}, nodes {d['nodes']}, listeners {d['jsEventListeners']}, a game still running: {cur}",flush=True)
    b.close()
# the first seven load each game's files once; from there on nothing new is loaded
half=R[6:];grow=(half[-1][1]-half[0][1])/max(1,len(half)-1);ok=grow<1.5 and all(r[2]==0 for r in R) and half[-1][4]<=half[0][4]+20 and not er
print(f"{'OK ' if ok else 'BAD'} after the seventh game: {grow:+.1f} MB a game, listeners {half[0][4]} to {half[-1][4]}, errors {er[:2]}");sys.exit(not ok)
