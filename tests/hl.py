from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch();errs=[];pg=b.new_page(viewport={"width":390,"height":844});pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto("http://127.0.0.1:8790/local.html#s/play/games");pg.wait_for_timeout(3000)
    pg.locator('[data-play="hl"]').first.click();pg.wait_for_timeout(600)
    pg.locator('[data-ks="nba"]').click();pg.locator('[data-ks="nfl"]').click();pg.wait_for_timeout(200)
    pg.screenshot(path='/tmp/bfs_tests/hl0.png')
    pg.get_by_role("button",name="Play").last.click();pg.wait_for_timeout(2500)
    for i in range(4):
        pg.locator('[data-hl="1"]').click();pg.wait_for_timeout(300);pg.screenshot(path=f'/tmp/bfs_tests/hl{i+1}.png');pg.wait_for_timeout(1500)
        if pg.locator('[data-hl]').count()==0: break
    print(errs[:3])
