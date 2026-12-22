import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
    for m in sys.argv[1].split(','):
        pg=b.new_page(viewport={"width":390,"height":760});errs=[];pg.on("pageerror",lambda e:errs.append(str(e)));pg.on("console",lambda x:errs.append(x.text[:150]) if x.type=='error' and 'net::' not in x.text and 'Failed to load' not in x.text else None)
        pg.goto(f"http://127.0.0.1:8790/tests/game.html?g={m}&q=1&auto=1");pg.wait_for_timeout(9000)
        if pg.locator('.a3go').count(): pg.click('.a3go')
        pg.wait_for_timeout(40000)
        hud=pg.evaluate("document.body.innerText.slice(0,160)").replace('\n',' | ')
        print(m,'|',hud,'|',errs[:3],flush=True);pg.close()
