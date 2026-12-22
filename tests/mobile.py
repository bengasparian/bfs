# Phone checks on the built site: every story kind opens, renders without errors, and its X is the element under the finger
# (even after scrolling), and a tap closes it; games open and close with the X; no page errors; nothing wider than the screen.
import json
from playwright.sync_api import sync_playwright
U="http://127.0.0.1:8790/local.html"; res=[]
def ok(c,m): res.append((c,m)); print(("PASS " if c else "FAIL ")+m)
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
    dev=p.devices["iPhone 13"]; ctx=b.new_context(**dev); pg=ctx.new_page(); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto(U);pg.wait_for_timeout(5000)
    W=pg.evaluate("innerWidth"); ow=pg.evaluate("document.documentElement.scrollWidth")
    ok(ow<=W+1,f"home fits the screen ({ow} <= {W})")
    S=json.load(open('/home/claude/bfs/data/stories.json'))['stories']
    picks={}
    for s in S:
        k=s['kind'] if s['kind']!='deep' else 'deep-'+s['sport']+'-'+s.get('sub','')
        picks.setdefault(k,s)
    def xcheck(sel,label):
        x=pg.locator(sel).first; bb=x.bounding_box()
        if not bb: ok(False,f"{label}: no close button"); return False
        cx,cy=bb['x']+bb['width']/2,bb['y']+bb['height']/2
        top=pg.evaluate(f"(()=>{{const e=document.elementFromPoint({cx},{cy});return e&&(e.closest('.bfsx,.artx')?'X':e.className||e.tagName)}})()")
        ok(top=='X' and bb['width']>=40 and bb['y']>=0,f"{label}: X tappable ({top}, {int(bb['width'])}px at y={int(bb['y'])})")
        return top=='X'
    for k,s in sorted(picks.items()):
        pg.goto(U+"#story/"+s['id']);pg.wait_for_timeout(1300)
        txt=pg.inner_text('#bfsovc') if pg.locator('#bfsovc').count() else ''
        bad=[w for w in ('undefined','NaN','null','[object') if w in txt]
        ok(len(txt)>200 and not bad,f"story {k}: renders ({len(txt)} chars){' '+str(bad) if bad else ''}")
        ow=pg.evaluate("Math.max(document.documentElement.scrollWidth,document.querySelector('.bfsovbox')?document.querySelector('.bfsovbox').scrollWidth:0)")
        ok(ow<=W+2,f"story {k}: fits the screen ({ow})")
        pg.evaluate("(()=>{const o=document.getElementById('bfsov');o&&o.scrollBy(0,2500);scrollBy(0,2500)})()");pg.wait_for_timeout(300)
        if xcheck('#bfsov .bfsx',f"story {k} after scrolling"):
            pg.locator('#bfsov .bfsx').first.tap();pg.wait_for_timeout(400)
            ok(pg.evaluate("document.getElementById('bfsov').hidden"),f"story {k}: X closes it")
    # the older NFL news and fantasy articles (their own viewer)
    A=json.load(open('/home/claude/bfs/articles.json'))['items']
    kinds={}
    for a in A: kinds.setdefault(a.get('kind'),a)
    for k,a in list(kinds.items())[:6]:
        pg.goto(U+"#news/a/"+a['id']);pg.wait_for_timeout(1500)
        vis=pg.evaluate("!document.getElementById('artv').hidden")
        ok(vis,f"old article {k}: opens")
        if not vis: continue
        pg.evaluate("document.getElementById('artv').scrollBy(0,3000)");pg.wait_for_timeout(300)
        if xcheck('#artv .artx',f"old article {k} after scrolling"):
            pg.locator('#artv .artx').first.tap();pg.wait_for_timeout(400)
            ok(pg.evaluate("document.getElementById('artv').hidden"),f"old article {k}: X closes it")
    for g in ('ft','pk','fg'):
        pg.goto(U+"#s/play/games");pg.wait_for_timeout(1500);pg.click(f"[data-play='{g}']")
        try: pg.wait_for_selector(".a3intro",timeout=60000)
        except Exception: ok(False,f"game {g}: start screen"); continue
        if xcheck('#pgame .bfsx',f"game {g} start screen"):
            pg.locator('#pgame .bfsx').first.tap();pg.wait_for_timeout(500)
            ok(pg.locator('#pgame').count()==0 or not pg.locator('#pgame').is_visible(),f"game {g}: X closes it")
    ok(not errs,f"no page errors {errs[:3]}")
    print("FAILED:",[m for c,m in res if not c])
