from playwright.sync_api import sync_playwright
import sys
U=sys.argv[1] if len(sys.argv)>1 else "local.html"
with sync_playwright() as p:
    b=p.chromium.launch()
    for start in ['','#s/nba','#players','#s/play/games','#s/nfl/power']:
        ctx=b.new_context(viewport={"width":390,"height":844});pg=ctx.new_page();errs=[]
        pg.on("pageerror",lambda e:errs.append(str(e)[:150]));pg.on("console",lambda m:errs.append(m.text[:150]) if m.type in('error','warning') and 'Failed to load' not in m.text and 'net::' not in m.text else None)
        cdp=ctx.new_cdp_session(pg);cdp.send("Emulation.setCPUThrottlingRate",{"rate":4})
        pg.add_init_script("window.__lt=[];new PerformanceObserver(l=>l.getEntries().forEach(e=>window.__lt.push(Math.round(e.duration)))).observe({type:'longtask',buffered:true})")
        pg.goto("http://127.0.0.1:8790/"+U+start);pg.wait_for_timeout(6000)
        lt=pg.evaluate("window.__lt");fcp=pg.evaluate("Math.round((performance.getEntriesByName('first-contentful-paint')[0]||{}).startTime||0)")
        # then visit the NFL list
        pg.evaluate("location.hash='players'");pg.wait_for_timeout(1500)
        rows=pg.evaluate("(document.getElementById('plist')||{innerText:''}).innerText.length")
        print(U,start or 'home','fcp',fcp,'max long task',max(lt) if lt else 0,'nfl list chars',rows,errs[:3])
        ctx.close()
