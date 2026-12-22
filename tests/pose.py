import sys
from playwright.sync_api import sync_playwright
qs=sys.argv[1] if len(sys.argv)>1 else ''
V=(sys.argv[2] if len(sys.argv)>2 else 'side,plate').split(',')
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
    for v in V:
        pg=b.new_page(viewport={"width":1300,"height":520});errs=[];pg.on("pageerror",lambda e:errs.append(str(e)));pg.on("console",lambda m:errs.append(m.text[:200]) if m.type=="error" else None)
        pg.goto(f"http://127.0.0.1:8790/tests/pose.html?view={v}&{qs}");pg.wait_for_timeout(9000);pg.screenshot(path=f"/tmp/bfs_tests/pose_{sys.argv[3] if len(sys.argv)>3 else ""}{v}.png");print(v,errs[:2]);pg.close()
