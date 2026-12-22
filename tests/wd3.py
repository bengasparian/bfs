from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch();errs=[]
    pg=b.new_page(viewport={"width":390,"height":844});pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto("http://127.0.0.1:8790/local.html#s/play/games");pg.wait_for_timeout(3500)
    pg.locator('[data-play="gp"]').first.click();pg.wait_for_timeout(800);pg.click('[data-ks="nba"]');pg.wait_for_timeout(2500)
    for nm in ('LeBron','Curry','Jokic'):
        pg.fill('#wdq',nm);pg.wait_for_timeout(300);bt=pg.locator('#wdac [data-k]').first
        if bt.count(): bt.click();pg.wait_for_timeout(300)
    pg.click('#wdgive');pg.wait_for_timeout(2500);pg.screenshot(path='/tmp/bfs_tests/wdend.png',full_page=True)
    pg.click('#pgame .bfsx');pg.wait_for_timeout(800)
    pg.locator('[data-play="gr"]').first.click();pg.wait_for_timeout(800);pg.click('[data-ks="nhl"]');pg.wait_for_timeout(2500)
    pg.locator('[data-c="0_0"]').click();pg.wait_for_timeout(300);pg.fill('#grq2','a');pg.wait_for_timeout(200)
    pg.click('#grfin');pg.wait_for_timeout(2500);pg.screenshot(path='/tmp/bfs_tests/grend.png',full_page=True)
    print(errs[:3])
