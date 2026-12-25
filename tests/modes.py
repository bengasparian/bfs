# every game in its two ways to play (a single game, and the season or career), phone and computer in turn: the built-in player goes through to
# the result screen, which has to be kept; the menu has to fit, an upgrade can be bought, and the two clubs (or the next opponent) can be picked
#   python tests/modes.py [game ... or game/mode, like ft/season]      the site has to be served on port 8790, with local.html built
import sys,json,time,re
from playwright.sync_api import sync_playwright
WAYS={'ft':['classic','one','season'],'dr':['classic','season'],'so':['classic','season'],'pk':['classic','season'],'bx':['classic','career'],'bb':['classic']}
ONLY={a.split('/')[0]:a.split('/')[1:] for a in sys.argv[1:]};GAMES=list(ONLY) or list(WAYS);WAYS.update({g:v for g,v in ONLY.items() if v});bad=0
def say(ok,*a):
    global bad;bad+=not ok;print('OK ' if ok else 'BAD',*a,flush=True)
def page(b,dev):
    cx=b.new_context(**({'viewport':{'width':1000,'height':600}} if dev=='desk' else {'viewport':{'width':390,'height':760},'has_touch':True,'is_mobile':True}),service_workers='block');pg=cx.new_page();er=[]
    pg.on('pageerror',lambda e:er.append(str(e)[:200]));pg.on('console',lambda m:er.append(m.text[:200]) if m.type=='error' and 'net::' not in m.text and 'Failed to load' not in m.text else None);pg.route('**/*',lambda r:r.continue_() if '127.0.0.1' in r.request.url or not r.request.url.startswith('http') else r.abort());return cx,pg,er
def go(pg,g):
    pg.goto('http://127.0.0.1:8790/local.html');pg.wait_for_function('window.BFSPLAY&&window.BFSARC');pg.wait_for_timeout(300);pg.evaluate(f"BFSPLAY.openGame('{g}')")
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for g in GAMES:
        if g!='bb':
            cx,pg,er=page(b,'phone');pg.add_init_script("if(!localStorage.getItem('bfsm_%s'))localStorage.setItem('bfsm_%s',JSON.stringify({tp:9,up:{},st:[],best:{},day:{}}))"%(g,g));go(pg,g);pg.wait_for_selector('.m3box',timeout=90000);n=pg.locator('.m3modes button').count();tabs=pg.locator('.m3modes button').all_inner_texts();fit=[]
            for i in range(n):
                pg.locator('.m3modes button').nth(i).click();pg.wait_for_timeout(200);w=pg.evaluate("(()=>{const e=document.querySelector('.m3box');return [e.scrollWidth-e.clientWidth,Math.round(e.getBoundingClientRect().right-innerWidth)]})()");fit+=[w] if w[0]>1 or w[1]>1 else [];pg.screenshot(path=f'/tmp/bfs_tests/menu_{g}_{i}.png')
                if i==0 and pg.locator('.m3vp').count():pg.locator('.m3vp [data-op]:not([disabled])').last.click();pg.wait_for_timeout(100);fit+=[] if pg.locator('.m3vp [data-op].on').count()==1 else ['op']
                if g=='bx' and i==1:pg.locator('.a3go').click();pg.wait_for_selector('.crs');pg.locator('[data-cr=pick]').nth(1).click();pg.screenshot(path='/tmp/bfs_tests/menu_bx_2.png');fit+=[] if pg.locator('.crs .on').count()==1 else ['pick']
                u=pg.locator('[data-up]:not([disabled])')
                if u.count():pg.evaluate("document.querySelector('[data-up]:not([disabled])').click()");pg.wait_for_timeout(100)
            sv=json.loads(pg.evaluate(f"localStorage.getItem('bfsm_{g}')"));say(n==(3 if g=='ft' else 2) and not fit and bool(sv['up']) and sv['tp']<9 and not er,g,'menu',tabs,sv['up'],fit,er[:2]);cx.close()
        for i,k in enumerate(WAYS[g]):
            t0=time.time();cx,pg,er=page(b,('desk','phone')[i%2]);pg.add_init_script("window.__bfs3dAuto=true;window.__bfs3dQ=0;window.__bfs3dFast=10;"+('' if g=='bb' else "window.__bfs3dMode=%s;"%json.dumps({'k':k,'lv':2})));go(pg,g);sv=''
            try:
                if g=='bb':pg.wait_for_selector('.bcq',timeout=20000);pg.screenshot(path='/tmp/bfs_tests/menu_bb_0.png',full_page=True);pg.locator('[data-q="b:7"]').click();pg.locator('[data-q=go]').click()
                pg.wait_for_selector('.m3res,.pgend',timeout=420000);t=pg.inner_text('.m3res,.pgend').replace('\n',' ')[:130];sv=pg.evaluate("Object.keys(localStorage).filter(k=>/_%s$|bfs_ballq/.test(k)).join()"%g);pg.screenshot(path=f'/tmp/bfs_tests/end_{g}_{k}.png');ok=not er and bool(sv) and not any(x in t for x in('undefined','NaN','null'))
            except Exception as x:ok=False;t='never finished '+str(x)[:80].replace('\n',' ');pg.screenshot(path=f'/tmp/bfs_tests/end_{g}_{k}.png')
            say(ok,g,k,'|',t,'|',sv,f'{time.time()-t0:.0f} s',er[:2]);cx.close()
    b.close()
print('modes ok' if not bad else f'{bad} PROBLEMS');sys.exit(bad>0)
