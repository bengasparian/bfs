"""My Player: the page for all six sports, an upgrade bought with training points, the 3D locker from the page and back, old #s/play/shop links,
no shop left anywhere, and the account copy (a newer game save on this device is never overwritten). Needs local.html and a server on 8790."""
import json,sys
from playwright.sync_api import sync_playwright
bad=0
def ok(n,c,x=''):
    global bad;print('OK  ' if c else 'BAD ',n,x,flush=True);bad+=not c
U="http://127.0.0.1:8790/local.html"
SEED={"bfsm_ft":{"tp":12,"up":{"rel":1}},"bfsme_basketball":{"v":1,"n":"Test Guard","num":7,"tone":3,"hair":2,"hc":0,"beard":1,"face":2,"build":1,"h":1.96,"c":4,"g":{}},
 "bfsk_ft":[{"no":1,"club":3,"w":5,"l":2,"o":0,"fin":"Champions","aw":["Most Valuable Player"],"st":{"g":9,"pts":88,"reb":30,"ast":25,"deep":14,"dunks":9}}],"bfsk_bx":{"w":3,"l":1,"d":0,"ko":2}}
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
    for W,H in ((390,844),(1280,860)):
        pg=b.new_page(viewport=dict(width=W,height=H));er=[];pg.on("pageerror",lambda e:er.append(str(e)[:250]))
        pg.route("**/*",lambda r:r.continue_() if r.request.url.startswith(("http://127.0.0.1","data:","blob:")) else r.abort())
        pg.add_init_script("for(const [k,v] of Object.entries(%s))if(localStorage.getItem(k)==null)localStorage.setItem(k,JSON.stringify(v))"%json.dumps(SEED))
        pg.goto(U+"#s/play/shop");pg.wait_for_selector(".mypl",timeout=40000)
        ok(f"{W} old shop link opens My Player",pg.evaluate("location.hash")=="#s/play/me",pg.evaluate("location.hash"))
        t=pg.inner_text(".mypl");ok(f"{W} name, record and title shown","TEST GUARD" in t.upper() and "5-2" in t and "Champions" in t)
        pg.screenshot(path=f"/tmp/bfs_tests/mp_{W}.png",full_page=True)
        n0=pg.evaluate("JSON.parse(localStorage.bfsm_ft)");pg.click(".mypl [data-train='ft:range']");pg.wait_for_timeout(500);n1=pg.evaluate("JSON.parse(localStorage.bfsm_ft)")
        ok(f"{W} an upgrade costs its points and is kept",n1["up"].get("range")==1 and n1["tp"]==n0["tp"]-2,n1)
        for s in ("football","hockey","soccer","baseball","boxing"):
            pg.click(f".mypl [data-mesp='{s}']");pg.wait_for_function(f"document.querySelector('.mypl [data-mesp={s}]').classList.contains('on')",timeout=8000)
            w=pg.evaluate("Math.max(document.documentElement.scrollWidth,...[...document.querySelectorAll('.mypl .panel,.mypl .m3u button')].map(e=>Math.ceil(e.getBoundingClientRect().right)))-innerWidth");ok(f"{W} {s} fits",w<=1,w)
        ok(f"{W} boxing record",'3-1' in pg.inner_text(".mypl"))
        ok(f"{W} no shop left","shop" not in pg.inner_text("body").lower())
        if W<500:
            pg.click(".mypl [data-lock]");pg.wait_for_selector(".lkp",timeout=60000);pg.wait_for_timeout(1500);pg.fill(".lkp input","Iron Test");pg.wait_for_timeout(300);pg.evaluate("document.querySelector('.lkp [data-act=done]').click()");pg.wait_for_selector("#pgame",state="detached",timeout=8000);pg.wait_for_timeout(700)
            ok("locker from the page and back, new name shown","IRON TEST" in pg.inner_text(".mypl").upper(),pg.inner_text(".mpwho h2"))
        # the account copy: newer here wins, newer there wins
        r=pg.evaluate("""()=>{localStorage.bfs_gsv='200';localStorage.bfsk_bx='{"w":9}';accApply({keys:{bfs_gsv:'100',bfsk_bx:'{"w":1}',ff_theme:'dark'}});const a=localStorage.bfsk_bx;accApply({keys:{bfs_gsv:'300',bfsk_bx:'{"w":12}'}});const c=localStorage.bfsk_bx;localStorage.removeItem('bfs_gsv');localStorage.bfsk_bx='{"w":12,"l":3,"d":1}';accApply({keys:{bfs_gsv:'400',bfsk_bx:'{"w":1}'}});return [a,c,localStorage.bfsk_bx]}""")
        ok(f"{W} account copy keeps the newer save",r==['{"w":9}','{"w":12}','{"w":12,"l":3,"d":1}'],r)
        ok(f"{W} no page errors",not er,er[:3]);pg.close()
    b.close()
print('BAD:',bad);sys.exit(bool(bad))
