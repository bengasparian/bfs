import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
    for lv in (1,3,5):
        pg=b.new_page(viewport={"width":390,"height":760});er=[];pg.on("pageerror",lambda e:er.append(str(e)))
        pg.goto("http://127.0.0.1:8790/local.html#s/play/games");pg.wait_for_timeout(1500);pg.click("[data-play='fd']");pg.wait_for_selector(".a3intro",timeout=60000)
        pg.add_script_tag(path="tests/flapbot.js");pg.locator('.a3lv button').nth(lv-1).click();pg.click(".a3go");pg.wait_for_timeout(300);pg.evaluate("flapbot()")
        last=None
        for i in range(30):
            pg.wait_for_timeout(1000);r=pg.evaluate("window.__bfs3dCur&&__bfs3dCur.state?(({score,swishes,dead,x})=>({score,swishes,dead,x}))(__bfs3dCur.state()):null")
            if r: last=r
            if not r or r['dead']: break
        print('level',lv,'after',i+1,'s',last,er);pg.close()
