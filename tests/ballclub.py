"""BFS Baseball, the club, through the page's own buttons: start a club, simulate whole seasons, draft, call up, sign, change position, and look
at the My Player page. An old save without a farm or a you is taken in too. Needs local.html and a server on 8790.  python tests/ballclub.py [years]"""
import json,sys
from playwright.sync_api import sync_playwright
Y=int(sys.argv[1]) if len(sys.argv)>1 else 5;bad=0
def ok(n,c,x=''):
    global bad;print('OK  ' if c else 'BAD ',n,x,flush=True);bad+=not c
U="http://127.0.0.1:8790/local.html"
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]);pg=b.new_page(viewport=dict(width=390,height=844));er=[];pg.on("pageerror",lambda e:er.append(str(e)[:250]))
    pg.route("**/*",lambda r:r.continue_() if r.request.url.startswith(("http://127.0.0.1","data:","blob:")) else r.abort())
    pg.add_init_script("""if(!localStorage.bfsme_baseball)localStorage.bfsme_baseball=JSON.stringify({v:1,n:'Test Slugger',num:44,tone:1,hair:3,hc:0,beard:2,face:4,build:2,h:1.9,c:2,g:{}})""")
    pg.goto(U+"#s/play/me");pg.wait_for_selector(".mypl",timeout=40000);pg.click("[data-mesp=baseball]");pg.wait_for_selector("[data-play=bb]");ok("no club yet, said plainly","No club yet" in pg.inner_text(".mypl"))
    pg.click("[data-play=bb]");pg.click("[data-q=club]");pg.wait_for_selector("#bcgo",timeout=20000);pg.click("[data-bpos=SS]");pg.click("#bcgo");pg.wait_for_selector(".bcv")
    S=lambda:pg.evaluate("JSON.parse(localStorage.bfs_ball)");clk=lambda s:pg.evaluate("s=>{const e=document.querySelector(s);if(!e||e.disabled)return false;e.click();return true}",s)
    me=lambda c:[h for h in c["team"]["hit"] if h.get("me")]
    m=me(S());ok("you are at shortstop with your name and number",len(m)==1 and (m[0]["pos"],m[0]["n"],m[0]["no"])==("SS","Test Slugger",44),m[0]["n"])
    tiers=[];drafted=0
    for y in range(Y):
        n=0
        while S()["sea"]["st"]!="over" and n<30:
            q=S()["played"];clk("[data-bact=sim]");pg.wait_for_function("q=>JSON.parse(localStorage.bfs_ball).played>q",arg=q,timeout=20000);n+=1
        c=S();h=c["hist"][-1];ok(f"year {y+1}: over after {n} games, in the book once",len(c["hist"])==y+1 and h["w"]+h["l"]==14 and h["ab"]>10,(h["w"],h["l"],h["fin"],h["h"],h["ab"],h["hr"]))
        if y==0:pg.screenshot(path="/tmp/bfs_tests/bc_over.png")
        ok("  no next season before the draft",not pg.query_selector("[data-bact=season]"));clk("[data-bact=draft]");pg.wait_for_selector("[data-pick]")
        if y==0:pg.screenshot(path="/tmp/bfs_tests/bc_draft.png")
        k=0
        while pg.query_selector("[data-pick]") and k<5:clk("[data-pick='0']");k+=1
        c=S();ok("  two picks, all sixteen made",k==2 and len(c["dr"]["log"])==16 and len(c["farm"])<=6,(k,len(c["farm"])))
        # what the board said a kid becomes is what he becomes
        clk("[data-btab=players]");pg.wait_for_selector("[data-up]");
        if y==0:pg.evaluate("document.querySelector('[data-up]').scrollIntoView({block:'center'})");pg.screenshot(path="/tmp/bfs_tests/bc_farm.png")
        w=S();clk("[data-up='0']");c=S();ok("  called up, and you stay in",len(me(c))==1 and len(c["team"]["hit"])==9 and len({h["pos"] for h in c["team"]["hit"]})==9 and len(c["team"]["sp"])==3 and len(c["team"]["rp"])==2,sorted(h["pos"] for h in c["team"]["hit"]) if len({h["pos"] for h in c["team"]["hit"]})<9 else '')
        if y==1:pg.select_option("[data-mypos]","CF");c=S();ok("  you move to center field",me(c)[0]["pos"]=="CF" and len({h["pos"] for h in c["team"]["hit"]})==9)
        clk("[data-btab=market]")
        for i in range(6):
            if clk("[data-sign]:not([disabled])"):break
        clk("[data-btab=club]");clk("[data-bact=season]");c=S();tiers.append(c["tier"]);a=[x.get("age",0) for x in c["team"]["hit"]+c["team"]["sp"]+c["team"]["rp"] if not x.get("me")]
        ok("  a new season, nobody past 39",c["sea"]["no"]==y+2 and c["sea"]["st"]=="reg" and max(a)<=39 and "dr" in c and c["dr"] is None,(round(sum(a)/len(a),1),"tier",c["tier"],"your rating",round(me(c)[0]["con"]*.36+me(c)[0]["pow"]*.3+me(c)[0]["spd"]*.14+me(c)[0]["glv"]*.2)))
    clk("[data-btab=league]");ok("your seasons in the league tab",pg.locator(".mpt tbody tr").count()==Y);pg.screenshot(path="/tmp/bfs_tests/bc_hist.png")
    # a save from before all this
    pg.evaluate("()=>{const c=JSON.parse(localStorage.bfs_ball);delete c.farm;delete c.hist;delete c.dr;c.team.hit.forEach(h=>delete h.me);localStorage.bfs_ball=JSON.stringify(c)}")
    pg.goto(U+"#s/nba");pg.reload();pg.goto(U+"#s/play/me");pg.wait_for_selector(".mypl",timeout=40000);pg.click("[data-mesp=baseball]");pg.wait_for_timeout(500);t=pg.inner_text(".mpcar");ok("an old club on the My Player page","your rating" in t and "BFS Sprays" in t);pg.screenshot(path="/tmp/bfs_tests/bc_page.png",full_page=True)
    pg.click("[data-play=bb]");pg.click("[data-q=club]");pg.wait_for_selector("[data-bact=play]",timeout=20000);c=S();ok("an old club takes you in at DH",len(me(c))==1 and me(c)[0]["pos"]=="DH" and c["farm"]==[] and c["hist"]==[])
    ok("no page errors",not er,er[:3]);b.close()
print('BAD:',bad);sys.exit(bool(bad))
