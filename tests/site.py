import re
import time,json
from playwright.sync_api import sync_playwright
fails=[]
def ok(c,m): print(("PASS " if c else "FAIL ")+m,flush=True); (None if c else fails.append(m))
U="http://127.0.0.1:8790/local.html"
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]);errs=[]
    pg=b.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    pg.route("**/*",lambda r:r.abort() if not r.request.url.startswith("http://127.0.0.1") else r.continue_())
    pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto(U);pg.wait_for_timeout(4000)
    txt=pg.inner_text("body");ok(len(txt)>500,"home renders")
    pg.screenshot(path="/tmp/bfs_tests/home.png")
    pg.goto(U+"#s/play/games");pg.wait_for_timeout(2500)
    for g in ["pk","so","ft","dr","bx","fd"]:
        pg.evaluate("document.querySelector('#pgame .bfsx')&&document.querySelector('#pgame .bfsx').click()");pg.wait_for_timeout(400)
        pg.goto(U+"#s/play/games");pg.wait_for_timeout(1500);pg.click(f"[data-play='{g}']")
        try: pg.wait_for_selector(".a3intro",timeout=60000);ok(True,f"{g}: 3D start screen")
        except Exception: ok(False,f"{g}: 3D start screen ({pg.inner_text('#pgame')[:120]!r})");continue
        en=[not pg.locator('.a3lv button').nth(i).is_disabled() for i in range(5)];ok(en==[True]*5,f"{g}: all five levels open")
        pg.screenshot(path=f"/tmp/bfs_tests/site_{g}_intro.png")
        pg.click(".a3go");pg.evaluate("window.__bfs3dAuto=1")
        if g=="fd":
            t0=time.time();pg.wait_for_function('window.__bfs3dCur&&__bfs3dCur.t>.5',timeout=60000)
            for _ in range(3): pg.evaluate('__bfs3dCur.act.down()');pg.wait_for_timeout(350)
            while time.time()-t0<300 and not pg.locator(".pgend").count(): pg.wait_for_timeout(1500)
            ok(pg.locator(".pgend").count()>0,f"{g}: plays to the end screen");
            if pg.locator(".pgend").count(): print('   ',pg.inner_text(".pgend")[:160].replace("\n"," | "))
        else:
            pg.wait_for_timeout(6000);ok(pg.locator(".a3bug").count()==1 or pg.locator(".pgend").count()==1,f"{g}: running (or already played out)");pg.screenshot(path=f"/tmp/bfs_tests/site_{g}_run.png")
        pg.evaluate("window.__bfs3dAuto=0")
    # closing a game mid-intro stops its 3D stage
    pg.evaluate("document.querySelector('#pgame .bfsx')&&document.querySelector('#pgame .bfsx').click()");pg.wait_for_timeout(400)
    pg.goto(U+"#s/play/games");pg.wait_for_timeout(1200);pg.click("[data-play='so']");pg.wait_for_selector(".a3intro",timeout=60000);pg.click("#pgame .bfsx");pg.wait_for_timeout(600)
    ok(pg.evaluate("!window.__bfs3dCur"),"closing a game stops its 3D scene")
    # trivia: history questions mixed in, no repeats on the next round
    pg.evaluate("document.querySelector('#pgame .bfsx')&&document.querySelector('#pgame .bfsx').click()");pg.wait_for_timeout(400)
    pg.goto(U+"#s/play/games");pg.wait_for_timeout(1200)
    if pg.locator("[data-play='tr']").count():
        pg.click("[data-play='tr']");pg.wait_for_timeout(1200)
        if pg.locator("[data-ks='all']").count(): pg.click("[data-ks='all']");pg.wait_for_timeout(300)
        if pg.get_by_role("button",name=re.compile("^Play")).count(): pg.get_by_role("button",name=re.compile("^Play")).last.click()
        pg.wait_for_timeout(2500);q=pg.inner_text(".trq") if pg.locator(".trq").count() else '';ok(len(q)>10,f"trivia question shows: {q[:90]!r}")
        seen=pg.evaluate("JSON.parse(localStorage.getItem('bfs_trseen')||'[]').length");ok(seen==10,f"trivia remembers the 10 asked ({seen})")
        hist=pg.evaluate("JSON.parse(localStorage.getItem('bfs_trseen')||'[]').filter(x=>x[0]==='h').length");ok(hist>=4,f"history questions in the set ({hist})")
    ok(not errs,f"no page errors {errs[:4]}")
print("FAILED:",fails or "none")
