"""The season's front office in the browser: enter the draft, roster, free agents, trades, history, then a finished season and every step of
the summer into year two. Usage: python tests/office.py [g:id ...]  (needs http.server on 8790)"""
import sys,json,os
from playwright.sync_api import sync_playwright
os.makedirs('/tmp/bfs_tests',exist_ok=True)
ALL=sys.argv[1:] or ['hoops:ft','hockey:so','football:dr','soccer:pk'];bad=0;SH=os.environ.get('SHOTS')
def ok(c,t):
    global bad;print(('OK   ' if c else 'BAD  ')+t,flush=True);bad+=not c
SIM="""async id=>{const S=await import('/web3d/season.js'),O=await import('/web3d/office.js');const L=O.load(id);let g,q=0;while((g=S.next(L))&&q++<60)S.result(L,Math.random()<.7?21:12,16,{st:{pts:9,reb:3,ast:2,goals:1,yds:190,td:2,shots:5}});S.write(L);return !!L.done}"""
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
    for x in ALL:
        g,i=x.split(':')
        for W,H in ((390,844),(1280,760)):
            cx=b.new_context(viewport=dict(width=W,height=H));pg=cx.new_page();er=[];pg.on("pageerror",lambda e:er.append(str(e)[:300]))
            n=[0]
            def shot(t):
                if SH:pg.screenshot(path=f'/tmp/bfs_tests/of_{i}_{W}_{n[0]:02d}_{t}.png')
                n[0]+=1
            def ofl():return pg.evaluate("()=>{const B=document.querySelector('.m3box'),r=B.getBoundingClientRect();return [...B.querySelectorAll('button,small,strong,td,span')].filter(e=>{if(e.closest('.oft,.mptw'))return 0;const q=e.getBoundingClientRect();return q.width&&(q.right>r.right+1.5||q.left<r.left-1.5)}).map(e=>e.className+':'+e.textContent.slice(0,30)).slice(0,4)}")
            pg.goto(f"http://127.0.0.1:8790/tests/game.html?g={g}&q=0");pg.wait_for_selector('.m3modes',timeout=60000);pg.click('[data-k=season]');pg.click('[data-s=draft]');shot('new');pg.click('.m3go .a3go');pg.wait_for_selector('.oft')
            W_=[ofl()]
            for t in ('table','roster','market','trades','history'):
                pg.click(f'.oft [data-id={t}]');pg.wait_for_timeout(60);shot(t);W_.append(ofl())
                if t=='trades':
                    pg.locator('[data-o=tm]').last.click();pg.locator('[data-o=th]').last.click();ok(pg.locator('.ofs').first.inner_text()!='',f'{i} {W}: the other club answers a trade: '+pg.locator('.ofs').first.inner_text())
                if t=='market':
                    r=pg.evaluate("async id=>{const O=await import('/web3d/office.js');const L=O.load(id);return L.ro[L.me].length}",i)
                    if pg.locator('[data-o=sign]:not([disabled])').count():
                        pg.locator('[data-o=sign]:not([disabled])').first.click();q=pg.evaluate("async id=>{const O=await import('/web3d/office.js');const L=O.load(id);return L.ro[L.me].length}",i);ok(q==r+1,f'{i} {W}: a free agent signs ({r} to {q})')
            ok(pg.evaluate(SIM,i),f'{i} {W}: the season plays out');pg.click('[data-k=classic]');pg.click('[data-k=season]');pg.click('.oft [data-id=next]');shot('done');pg.click('.m3go .a3go');pg.wait_for_timeout(80)
            seen=[]
            for k in range(30):
                st=pg.evaluate("async id=>{const O=await import('/web3d/office.js');const L=O.load(id);return L.off?L.off.st:'on:'+L.no}",i)
                if not seen or seen[-1]!=st:seen.append(st);shot(st.replace(':',''));W_.append(ofl())
                if st.startswith('on:'):break
                if st=='keep' and pg.locator('[data-o=let]').count():pg.locator('[data-o=let]').last.click()
                if st=='draft':pg.locator('[data-o=draft]').first.click();pg.wait_for_timeout(40);continue
                if st=='trim':
                    while pg.evaluate("async id=>{const O=await import('/web3d/office.js'),F=await import('/web3d/club.js');const o=F.over(O.load(id));return !!(o.men||o.pay)}",i):
                        pg.locator('[data-o=cut]').last.click();pg.locator('[data-o=cut]').last.click()
                if st=='you':pg.locator('[data-o=join]').last.click();continue
                pg.click('.m3go .a3go');pg.wait_for_timeout(40)
            ok(seen[-1]=='on:2' and seen[0]=='keep',f'{i} {W}: the summer: '+' > '.join(seen));pg.click('.oft [data-id=history]');shot('book');ok(pg.locator('.mpt tbody tr').count()>=1 and 'MVPs' in pg.locator('.mpsum').inner_text(),f'{i} {W}: the season is in the book')
            pg.evaluate(SIM,i);pg.click('[data-k=classic]');pg.click('[data-k=season]');pg.click('.oft [data-id=next]');pg.click('.m3go .a3go');pg.click('.a3r > [data-o=auto]');t=pg.locator('.m3go .a3go').inner_text();ok('3' in t,f'{i} {W}: the staff can run the summer ({t})')
            if W>1000:
                pg.click('.m3me');pg.wait_for_selector('.lkp',timeout=60000);pg.click('[data-act=done]');pg.wait_for_selector('.m3modes',timeout=60000);ok(pg.locator('.m3me').count()==1,f'{i} {W}: the locker room and back to the same menu')
            W_=[w for w in W_ if w];ok(not W_,f'{i} {W}: nothing sticks out {W_[:2] or ""}');ok(not er,f'{i} {W}: no page errors {er[:3] or ""}');cx.close()
    b.close()
sys.exit(1 if bad else 0)
