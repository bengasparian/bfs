# screenshots each game at a phone and a desktop size, a few moments into auto-play
import sys
from playwright.sync_api import sync_playwright
mods=sys.argv[1].split(',')
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
    for m in mods:
        for nm,vp in (('ph',{"width":390,"height":760}),('dt',{"width":1280,"height":680})):
            pg=b.new_page(viewport=vp);errs=[];pg.on("pageerror",lambda e:errs.append(str(e)))
            pg.goto(f"http://127.0.0.1:8790/tests/game.html?g={m}&q="+(sys.argv[2] if len(sys.argv)>2 else "0"));pg.wait_for_timeout(8000)
            if pg.locator('.a3go').count(): pg.click('.a3go')
            pg.wait_for_timeout(4000);pg.screenshot(path=f"/tmp/bfs_tests/fr_{m}_{nm}.png")
            print(m,nm,errs[:2],flush=True);pg.close()
