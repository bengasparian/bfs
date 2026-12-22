import sys
from playwright.sync_api import sync_playwright
from PIL import Image
vp={"ph":{"width":390,"height":760},"dt":{"width":1280,"height":680}}[sys.argv[1]]
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
    pg=b.new_page(viewport=vp);errs=[];pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto("http://127.0.0.1:8790/tests/game.html?g=hoops&q=1&auto=1");pg.wait_for_timeout(9000)
    if pg.locator('.a3go').count(): pg.click('.a3go')
    shots=[];last=None
    for i in range(60):
        pg.wait_for_timeout(900);t=pg.inner_text('.a3bug') if pg.locator('.a3bug').count() else str(i)
        lab=t.split('\n')[0]
        if lab!=last: last=lab;pg.wait_for_timeout(700);pg.screenshot(path=f"/tmp/hc_{len(shots)}.png");shots.append(lab)
        if len(shots)>=10: break
    print(shots,errs[:2])
    w,h=(vp['width']//2,vp['height']//2);W=Image.new('RGB',(w*5,h*2))
    for i in range(len(shots)): W.paste(Image.open(f"/tmp/hc_{i}.png").resize((w,h)),((i%5)*w,(i//5)*h))
    W.save(f"/tmp/bfs_tests/hoopcam_{sys.argv[1]}.png")
