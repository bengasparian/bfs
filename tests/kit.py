import sys
from playwright.sync_api import sync_playwright
q=sys.argv[1] if len(sys.argv)>1 else ''
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
    for cam in ('close','far'):
        pg=b.new_page(viewport={"width":900,"height":700});errs=[];pg.on("pageerror",lambda e:errs.append(str(e)))
        pg.goto(f"http://127.0.0.1:8790/tests/kit.html?cam={cam}{q}");pg.wait_for_timeout(12000);pg.screenshot(path=f"/tmp/bfs_tests/kit_{cam}.png");print(cam,errs[:2]);pg.close()
