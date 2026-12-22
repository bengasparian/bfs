from playwright.sync_api import sync_playwright
U="http://127.0.0.1:8790/local.html"
with sync_playwright() as p:
    b=p.chromium.launch();c=b.new_context();pg=c.new_page();er=[];pg.on("pageerror",lambda e:er.append(str(e)))
    pg.goto(U);print('registered',pg.evaluate("navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(r=>r.active&&r.active.state)"))
    pg.wait_for_timeout(1500);pg.reload();pg.wait_for_timeout(3000)
    print('controlled',pg.evaluate("!!navigator.serviceWorker.controller"),pg.evaluate("caches.open('bfs-v2').then(c=>c.keys()).then(k=>k.map(x=>x.url.split('8790/')[1]).slice(0,60))"))
    pg.evaluate("fetch('assets3d/athlete_base.glb').then(r=>r.arrayBuffer())");pg.wait_for_timeout(800)
    c.set_offline(True);pg.reload();pg.wait_for_timeout(2500)
    print('offline page',pg.evaluate("document.querySelector('main').innerText.length"),'model',pg.evaluate("fetch('assets3d/athlete_base.glb').then(r=>r.status)"),er)
