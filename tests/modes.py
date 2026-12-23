# plays every way to play the seven 3D games (classic, career, each mode, the daily) to the result screen, with the built-in player, and checks
# that the result, the stars and the training points are kept, that an upgrade can be bought, and that the menu fits the screen
#   python tests/modes.py [game ... or game/mode, like ft/heat]      the site has to be served on port 8790, with local.html built
import sys,json
from playwright.sync_api import sync_playwright
WAYS={'ft':['career:1','career:5','contest','heat','season','daily'],'pk':['career:0','career:11','cup','keep','daily'],'hr':['career:5','bracket','outs','daily'],'fg':['career:0','career:7','long','daily'],'so':['career:4','sudden','style','three','season','daily'],'dr':['career:0','career:2','career:10','winner','fourth','season','daily'],'bx':['career:0','career:7','career:11','gaunt','daily']}
ONLY={a.split('/')[0]:a.split('/')[1:] for a in sys.argv[1:]};GAMES=list(ONLY) or list(WAYS);WAYS.update({g:v for g,v in ONLY.items() if v});bad=0
def page(b,dev):
    cx=b.new_context(**({'viewport':{'width':1280,'height':760}} if dev=='desk' else {'viewport':{'width':390,'height':760},'has_touch':True,'is_mobile':True}),service_workers='block');pg=cx.new_page();er=[]
    pg.on('pageerror',lambda e:er.append(str(e)[:200]));pg.on('console',lambda m:er.append(m.text[:200]) if m.type=='error' and 'net::' not in m.text and 'Failed to load' not in m.text else None);pg.route('**/*espn*',lambda r:r.abort());return cx,pg,er
def go(pg,g):
    pg.goto('http://127.0.0.1:8790/local.html');pg.wait_for_function('window.BFSPLAY&&window.BFSARC');pg.wait_for_timeout(300);pg.evaluate(f"BFSPLAY.openGame('{g}')")
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for g in GAMES:
        # the menu, on a phone: every tab fits, and an upgrade can be bought
        cx,pg,er=page(b,'phone');pg.add_init_script("if(!localStorage.getItem('bfsm_%s'))localStorage.setItem('bfsm_%s',JSON.stringify({tp:9,up:{},st:[],best:{},day:{}}))"%(g,g));go(pg,g);pg.wait_for_selector('.m3box',timeout=60000);n=pg.locator('.m3modes button').count()
        for i in range(n):
            pg.locator('.m3modes button').nth(i).click();pg.wait_for_timeout(150);w=pg.evaluate("(()=>{const e=document.querySelector('.m3box');return [e.scrollWidth-e.clientWidth,e.getBoundingClientRect().right-innerWidth]})()")
            if w[0]>1 or w[1]>1:bad+=1;print('BAD',g,'menu tab',i,'too wide',w)
            u=pg.locator('[data-up]:not([disabled])')
            if u.count():u.first.click();pg.wait_for_timeout(100)
        sv=json.loads(pg.evaluate(f"localStorage.getItem('bfsm_{g}')"));ok=bool(sv['up']) and sv['tp']<9 and not er;bad+=not ok;print('OK ' if ok else 'BAD',g,'menu and upgrades',sv['up'],er[:2],flush=True);cx.close()
        for i,w in enumerate(WAYS[g]):
            k,_,e=w.partition(':');cx,pg,er=page(b,('desk','phone')[i%2]);cfg={'k':k,'lv':2,**({'ev':int(e)} if e else {})}
            pg.add_init_script("window.__bfs3dAuto=true;window.__bfs3dQ=0;window.__bfs3dFast=10;window.__bfs3dMode=%s;"%json.dumps(cfg));go(pg,g)
            try:pg.wait_for_selector('.m3res,.pgend',timeout=240000);t=pg.inner_text('.m3res,.pgend').replace('\n',' ')[:110];sv=pg.evaluate(f"localStorage.getItem('bfsm_{g}')");ok=not er and bool(sv) and not any(x in t for x in('undefined','NaN')) and json.loads(sv)['tp']<=7      # one event pays 7 training points at the most: more means the result was paid twice
            except Exception as x:ok=False;t='never finished'
            bad+=not ok;print('OK ' if ok else 'BAD',g,w,'|',t,er[:2],flush=True);cx.close()
    b.close()
print('modes ok' if not bad else f'{bad} PROBLEMS');sys.exit(bad>0)
