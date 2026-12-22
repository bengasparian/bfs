import sys
from playwright.sync_api import sync_playwright
m=sys.argv[1]
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
    pg=b.new_page(viewport={"width":390,"height":760});errs=[];pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:8790/tests/game.html?g={m}&q=1&auto=1");pg.wait_for_timeout(9000)
    if pg.locator('.a3go').count(): pg.click('.a3go')
    for i in range(14): pg.wait_for_timeout(700);pg.screenshot(path=f"/tmp/bfs_tests/ks_{m}_{i:02d}.png")
    print(errs[:3])
