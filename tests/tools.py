# the season tools: playoff odds (and picking games), comparing teams, the injury report, score filters, calendar and CSV files, the bot's
# answers, on a computer and a phone, with ESPN stood in for.  python tests/tools.py (local.html built; it starts its own server on 8795)
import sys,json,re,time
from playwright.sync_api import sync_playwright
import http.server,threading,functools,os
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
sv=http.server.ThreadingHTTPServer(('127.0.0.1',8795),Q);threading.Thread(target=sv.serve_forever,daemon=True).start()
D=json.load(open('data/nba.json'));T=D['teams'];PR=json.load(open('data/pr_nba.json'))['players']
def team(i,ha,sc):t=T[i];return {"homeAway":ha,"score":str(sc),"team":{"id":i,"abbreviation":t['ab'],"displayName":t['n'],"shortDisplayName":t['s'],"logo":"","color":t['c']},"records":[{"type":"total","summary":t['rec']}]}
ev=[]
for k,(r,s) in enumerate(zip(D['rest'][:8],['in','in','pre','pre','pre','post','post','pre'])):
    ev.append({"id":str(9000+k),"date":"2026-12-22T%02d:00Z"%(12+k),"status":{"type":{"state":s,"shortDetail":s,"completed":s=='post'}},"competitions":[{"competitors":[team(r[1],'home',100+k),team(r[2],'away',99)]}]})
inj={"injuries":[{"id":t,"displayName":T[t]['n'],"injuries":[{"status":"Out" if i%2==0 else "Day-To-Day","date":"2026-12-20T00:00Z","athlete":{"displayName":p['n'],"position":{"abbreviation":p['p']},"links":[{"href":f"https://www.espn.com/nba/player/_/id/{p['e']}/x"}]},"details":{"type":"Knee","detail":"Sprain","side":"Left","returnDate":"2027-01-05"}} for i,p in enumerate([p for p in PR if p.get('ti')==t][:4])]} for t in list(T)[:9]]}
def route(r):
    u=r.request.url
    if 'injuries' in u:return r.fulfill(json=inj)
    if 'scoreboard' in u and '/nba/' in u:return r.fulfill(json={"events":ev})
    if 'espn' in u:return r.abort()
    return r.continue_() if '127.0.0.1' in u else r.abort()
bad=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    for nm,o in(('d',dict(viewport={'width':1240,'height':900})),('p',dict(viewport={'width':390,'height':800},has_touch=True,is_mobile=True))):
        cx=b.new_context(**o);cx.add_init_script("localStorage.setItem('bfs_fav',JSON.stringify({t:['nba:13'],p:[]}))");g=cx.new_page();er=[];g.on('pageerror',lambda e:er.append(str(e)));g.route('**/*',route)
        g.goto('http://127.0.0.1:8795/local.html#s/nba/odds');t=time.time();g.wait_for_selector('.odtb',timeout=40000);print(nm,'odds in',round(time.time()-t,1));g.wait_for_timeout(1500)
        W=lambda:g.evaluate("[document.documentElement.scrollWidth,innerWidth]")
        g.screenshot(path=f'/tmp/bfs_tests/tools_{nm}1.png');print('width',W())
        g.locator('.odp').nth(1).click();g.wait_for_selector('.odn',timeout=20000);g.evaluate("document.querySelector('[data-odx=fav]').click()");g.wait_for_timeout(3500);print(g.inner_text('.odn'),g.evaluate("document.querySelectorAll('.odtb .bch').length"))
        g.locator('.odtb .odt').nth(6).click();g.wait_for_selector('.odq',timeout=20000);g.wait_for_timeout(1200);g.screenshot(path=f'/tmp/bfs_tests/tools_{nm}2.png');print(W())
        g.evaluate("document.querySelector('.odb').scrollIntoView()");g.wait_for_timeout(500);g.screenshot(path=f'/tmp/bfs_tests/tools_{nm}3.png')
        for i,(h,sel) in enumerate([('vs/nba/2/13','.vst'),('s/nba/scores','.scf'),('s/nba/inj','.injw'),('team/nba/13','.tmbtns'),('vs/epl/359/382','.vst'),('s/nhl/odds','.odtb'),('s/mlb/odds','.bexp'),('s/wnba/odds','.bexp'),('vs/ncaaf/61/333','.vst')]):
            g.evaluate(f"location.hash='{h}'")
            try:g.wait_for_selector(sel,timeout=15000)
            except Exception as e:bad.append('missing '+nm+' '+h)
            g.wait_for_timeout(900);g.screenshot(path=f'/tmp/bfs_tests/tools_{nm}{4+i}.png');w=W();print(h,w);bad+=['too wide '+nm+' '+h] if w[0]>w[1] else []
            if h=='s/nba/scores':
                for k in('live','mine','post',''):g.evaluate(f"BFSV.f('{k}')");g.wait_for_timeout(500);print(k,g.evaluate("document.querySelectorAll('#hubbody .sg').length"),end=' ')
                g.evaluate("BFSV.s()");g.wait_for_timeout(500);print(g.evaluate("[...document.querySelectorAll('#hubbody .sg')].map(x=>x.querySelectorAll('.sgn b')[0].textContent+'-'+x.querySelectorAll('.sgn b')[1].textContent).slice(0,4)"));g.evaluate("BFSV.s()")
            if h=='team/nba/13':
                with g.expect_download() as d:g.click('[data-cal]')
                x=open(d.value.path()).read();print(d.value.suggested_filename,x.count('VEVENT')//2,x[:420].replace('\r\n','|'))
        g.evaluate("location.hash='s/nba/power'");g.wait_for_timeout(1500)
        with g.expect_download() as d:g.click('[data-csv]')
        print(d.value.suggested_filename,open(d.value.path()).read()[:330])
        for q in("what are the Knicks playoff odds","chance the packers win the super bowl"):print(g.evaluate("async q=>{const r=await BFS.quickAnswer(q);return r&&r.html}",q))
        print('errors',er);bad+=er
print('tools ok' if not bad else 'PROBLEMS '+str(bad));sys.exit(1 if bad else 0)
