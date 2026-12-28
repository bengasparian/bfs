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
    # the quizzes: each one opens, plays and closes
    pg.goto(U+"#s/play/games");pg.wait_for_timeout(2500);ok(pg.locator("[data-play]").count()==5,"five quizzes on the page")
    for g,lg in (("hl","nba"),("gp","nba"),("gr","nhl"),("pick",None)):
        pg.click(f"[data-play='{g}']");pg.wait_for_timeout(700)
        if lg: pg.click(f"[data-ks='{lg}']");pg.wait_for_timeout(300)
        go=pg.get_by_role("button",name=re.compile("^Play$"))
        if go.count(): go.last.click()
        pg.wait_for_timeout(2500);t=pg.inner_text("#pgstage");ok(len(t)>60 and not re.search("undefined|NaN|null",t),f"{g}: runs ({t[:60]!r})")
        if g=="hl":
            for _ in range(20):
                if not pg.locator("[data-hl]").count(): break
                pg.locator("[data-hl='1']").click();pg.wait_for_timeout(1900)
            ok(pg.locator(".pgend").count()==1,"hl: ends with a score");ok(pg.evaluate("localStorage.getItem('bfs_best')!==null")or "0 in a row" in pg.inner_text(".pgend"),"hl: the best score is kept")
        pg.screenshot(path=f"/tmp/bfs_tests/site_{g}.png");pg.click("#pgame .bfsx");pg.wait_for_timeout(300);ok(pg.locator("#pgame").count()==0,f"{g}: X closes it")
    # the old links of what is gone open the front page
    for h in ("community","u/ben","dm","s/play/online/ABCDE","s/play/me","s/play/lboard"):
        pg.goto(U+"#"+h);pg.wait_for_timeout(700);ok(pg.locator("#hubbody").inner_text()!="",f"old link #{h}: {pg.evaluate('location.hash')}")
    # trivia: history questions mixed in, no repeats on the next round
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
