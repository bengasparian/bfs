# full-size pictures of a game while it plays itself: shot.py <game> <phone|desk> <ms,ms,...> [quality] [scale]   (times after Play is pressed)
import sys
from playwright.sync_api import sync_playwright
g,dev,T=sys.argv[1],sys.argv[2],[int(x) for x in sys.argv[3].split(',')];q=sys.argv[4] if len(sys.argv)>4 else '2';sc=float(sys.argv[5]) if len(sys.argv)>5 else 1
vp={"width":390,"height":760} if dev=='phone' else {"width":1280,"height":720}
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]);pg=b.new_page(viewport=vp,device_scale_factor=sc);er=[];pg.on("pageerror",lambda e:er.append(str(e)));pg.on("console",lambda m:er.append(m.text[:300]) if m.type=="error" else None)
    pg.goto(f"http://127.0.0.1:8790/tests/game.html?g={g}&q={q}");
    try: pg.wait_for_selector('.a3go',timeout=28000)
    except Exception: print(g,dev,'did not start',er[:4]);sys.exit(1)
    pg.wait_for_timeout(300);pg.click('.a3go');pg.evaluate('window.__bfs3dAuto=1')
    t=0
    for k,x in enumerate(T): pg.wait_for_timeout(max(0,x-t));t=x;pg.screenshot(path=f'/tmp/bfs_tests/shot_{g}_{dev}_{k}.png')
    print(g,dev,er[:3])
