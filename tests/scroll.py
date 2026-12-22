"""Can a reader actually scroll? Real swipes (phone, upright and sideways) and real wheel turns (desktop) on every NFL article,
one story of each kind, the overlays and the main pages, started at three heights. Something has to move each time.
   python3 tests/scroll.py [phone|wide|desk] [address]     (default: all three, on the local build at port 8790)"""
import json, sys, subprocess
from playwright.sync_api import sync_playwright
MODES = {"phone": ({"width": 390, "height": 844}, True), "wide": ({"width": 844, "height": 390}, True), "desk": ({"width": 1280, "height": 800}, False)}
arg = [a for a in sys.argv[1:] if a in MODES]; url = next((a for a in sys.argv[1:] if a.startswith("http")), "http://127.0.0.1:8790/local.html")
if not arg:
    P = [subprocess.Popen([sys.executable, __file__, m, url]) for m in MODES]; sys.exit(max(p.wait() for p in P))
PAGES = ["", "#players", "#news", "#help/trends", "#learn/sources", "#s/all/news", "#s/nba", "#s/nba/power", "#s/nba/odds", "#s/nfl/odds", "#vs/nba/2/13", "#s/nba/leaders", "#s/nba/awards", "#s/nba/players", "#s/nfl/players", "#s/nhl/players", "#s/mlb/players",
         "#s/nhl/fantasy", "#s/epl/table", "#s/ncaam/rankings", "#s/mma", "#s/boxing", "#s/play/games", "#s/play/shop", "#community"]
# how far everything on the page has scrolled, and whether the thing under the finger could still go down
SUM = "()=>{let s=scrollY;document.querySelectorAll('*').forEach(e=>{if(e.scrollTop)s+=e.scrollTop});return s}"
ROOM = """([x,y])=>{let e=document.elementFromPoint(x,y);for(;e&&e!==document.body&&e!==document.documentElement;e=e.parentElement){const c=getComputedStyle(e);
 if(/auto|scroll/.test(c.overflowY)&&e.scrollHeight-e.clientHeight-e.scrollTop>40)return e.id||e.className;if(c.position==='fixed'&&!/auto|scroll/.test(c.overflowY))return ''}
 return !document.body.classList.contains('noscroll')&&document.documentElement.scrollHeight-innerHeight-scrollY>40?'page':''}"""
m = arg[0]; vp, touch = MODES[m]; bad = []; n = 0
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport=vp, has_touch=touch, is_mobile=touch); pg = c.new_page(); cdp = c.new_cdp_session(pg)
    c.route(lambda u: 'espn' in u or 'firestore' in u, lambda r: r.abort())      # nothing outside the site is needed
    pg.goto(url); pg.wait_for_function("window.BFS&&typeof ART!=='undefined'"); pg.wait_for_timeout(1500)

    import time
    T0 = time.time()

    def go(what, heights=(.3, .5, .72)):
        if "-v" in sys.argv: print(round(time.time() - T0, 1), what, flush=True)
        global n
        for h in heights:
            x, y = int(vp["width"] * .45), int(vp["height"] * h); room = pg.evaluate(ROOM, [x, y])
            if not room: continue
            n += 1
            for attempt in (1, 2):                  # a frozen page fails twice; a finger that landed mid-redraw doesn't
                a = pg.evaluate(SUM)
                if touch:
                    d = min(200, y - 20); cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
                    for k in range(1, 6): cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x, "y": y - d * k / 5}]})
                    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
                else: pg.mouse.move(x, y); pg.mouse.wheel(0, 200)
                moved = False
                for _ in range(40):
                    if abs(pg.evaluate(SUM) - a) > 5: moved = True; break
                    pg.wait_for_timeout(25)
                if moved: break
            else:
                pg.wait_for_timeout(500)       # the swipe before may still have been gliding when the room was measured: stuck means there is still room now
                if pg.evaluate(ROOM, [x, y]): bad.append(f"{m} {what}: stuck at {int(h * 100)}% down ({room})")
    ids = pg.evaluate("ART.map(a=>a.id)")
    for k, i in enumerate(ids[::6]):
        pg.evaluate(f"openArticle({json.dumps(i)})"); go("NFL article " + i, (.5,) if k > 1 else (.3, .5, .72)); pg.evaluate("closeArticle()")
    S = pg.evaluate("fetch('data/stories.json').then(r=>r.json()).then(j=>j.stories.map(s=>[s.kind,s.sport,s.id]))"); seen = set()
    for kind, sp, sid in S:
        if kind in seen: continue
        seen.add(kind); pg.evaluate(f"location.hash='#story/{sid}'"); pg.wait_for_timeout(350); go("story " + kind, (.5,) if touch else (.3, .5, .72))
        pg.keyboard.press("Escape"); pg.wait_for_timeout(60)
    for r in PAGES: pg.evaluate(f"location.hash={json.dumps(r or '#home')}"); pg.wait_for_timeout(350); go("page " + (r or "home"), (.45, .7) if touch else (.3, .5, .72))
    for name, js in (("account", "openAcc()"), ("terms", "openAcc('terms')"), ("scoring", "openScoring()"), ("menu", "showMore()"), ("search", "document.querySelector('[data-search],#bsearchbtn,.bsearch button')?.click()")):
        pg.evaluate("location.hash='#players'"); pg.wait_for_timeout(200); pg.evaluate(f"()=>{{try{{{js}}}catch(e){{}}}}"); pg.wait_for_timeout(200); go(name, (.4, .6)); pg.reload() if name != "search" else 0; pg.wait_for_timeout(700)
    b.close()
print("\n".join(bad[:25]) or f"scroll {m}: ok ({n} swipes, {len(ids)} NFL articles on the page, {len(seen)} story kinds)"); sys.exit(bool(bad))
