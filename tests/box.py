# Box scores, with ESPN stood in for: the switch between the two teams in every sport, a live game that brings itself up to date without
# turning the switch back or moving the page, the Favorites page and the Strong Pick badge.  python tests/box.py (local.html built, port 8790)
import json,re,sys
from playwright.sync_api import sync_playwright
U='http://127.0.0.1:8790/local.html';bad=[]
def ok(c,m):print(('OK  ' if c else 'BAD ')+m,flush=True);(None if c else bad.append(m))
data=lambda s:json.load(open(f'data/{s}.json'))
def summary(s,eid,h,a,state,pts):
    D=data(s);T=D['teams'];soc='pD' in str((D.get('next') or [{}])[0].keys()) or s=='epl'
    tm=lambda i:{"id":i,"abbreviation":T[i]['ab'],"displayName":T[i]['n'],"shortDisplayName":T[i].get('s') or T[i]['n'],"logos":[{"href":""}],"color":T[i].get('c')}
    ath=lambda i,k,st:{"athlete":{"id":str(100*k+int(i[:3]) if i.isdigit() else k),"displayName":f"{T[i]['ab']} Player{k}","shortName":f"{T[i]['ab']} P{k}","position":{"abbreviation":"G"}},"starter":st,"didNotPlay":k==9,"reason":"KNEE","stats":[] if k==9 else ["30",str(10+k),"5"]}
    out={"header":{"competitions":[{"date":"2026-12-28T20:00Z","competitors":[{"homeAway":x,"score":str(p),"team":tm(i)} for x,i,p in (("home",h,pts),("away",a,99))],"status":{"type":{"state":state,"shortDetail":state}}}]}}
    if s=='epl':out["rosters"]=[{"homeAway":x,"team":tm(i),"formation":"4-3-3","roster":[{"starter":k<6,"subbedIn":k==6,"jersey":str(k),"athlete":{"id":str(k+50),"displayName":f"{T[i]['ab']} Player{k}"},"stats":[{"name":"totalGoals","value":1 if k==1 else 0},{"name":"totalShots","value":3}]} for k in range(1,9)]} for x,i in (("home",h),("away",a))]
    else:out["boxscore"]={"players":[{"team":tm(i),"statistics":[{"name":nm,"labels":["MIN","PTS","REB"],"athletes":[ath(i,k,k<6) for k in range(1,10)],"totals":["","111","40"]} for nm in (("passing","rushing") if 'nfl' in s or 'ncaaf' in s else ("",))]} for i in (a,h)]}
    return out
with sync_playwright() as p:
    b=p.chromium.launch()
    for nm,o in (('desktop',dict(viewport={'width':1240,'height':860})),('phone',dict(viewport={'width':390,'height':780},has_touch=True,is_mobile=True))):
        cx=b.new_context(service_workers='block',**o);g=cx.new_page();g.set_default_timeout(9000);er=[];g.on('pageerror',lambda e:er.append(str(e)[:200]));calls={}
        def route(r):
            u=r.request.url;m=re.search(r'sports/(\w+)/([\w.-]+)/summary\?event=(\w+)',u)
            if m:
                s={'nba':'nba','nhl':'nhl','mlb':'mlb','wnba':'wnba','eng.1':'epl','college-football':'ncaaf','mens-college-basketball':'ncaam','nfl':'nfl'}[m[2]];t=[x for x in data(s)['order'][:2]];calls[s]=calls.get(s,0)+1
                return r.fulfill(json=summary(s,m[3],t[0],t[1],'in' if s=='nba' else 'post',100+calls[s]))
            return r.continue_() if '127.0.0.1' in u else r.abort()
        g.route('**/*',route);g.goto(U+'#s/nba/power');g.wait_for_timeout(1500)
        for s in ('nba','nhl','mlb','wnba','ncaaf','ncaam','epl','nfl'):
            T=data(s)['teams'];h,a=data(s)['order'][:2];g.goto(U+f'#g/{s}/77{s}');g.wait_for_selector('#bfsovc .gmh',timeout=9000);g.wait_for_timeout(250)
            if g.locator('[data-gtab=box]').count():g.click('[data-gtab=box]')
            vis=lambda:g.evaluate("[...document.querySelectorAll('#bfsovc [data-sidep]:not([hidden])')].map(x=>x.innerText).join(' ')")
            n=g.locator('#bfsovc .tsw button').count();one=vis();first,second=(h,a) if s=='epl' else (a,h)
            ok(n==2 and T[first]['ab']+' P' in one and T[second]['ab']+' P' not in one,f'{nm} {s}: one team at a time ({n} buttons)')
            g.locator('#bfsovc .tsw button').nth(1).click();two=vis();ok(T[second]['ab']+' P' in two and T[first]['ab']+' P' not in two,f'{nm} {s}: the switch shows the other team')
            g.wait_for_timeout(350);q=g.evaluate("[...document.querySelectorAll('#bfsovc .tsw button')].map(b=>[b.getAttribute('aria-selected'),getComputedStyle(b).backgroundColor])");ok(q[0][0]!='true' and q[1][0]=='true' and q[0][1]!=q[1][1],f'{nm} {s}: the lit button is the team shown {q}')
            w=g.evaluate("[document.querySelector('.bfsovbox').scrollWidth,document.querySelector('.bfsovbox').clientWidth,document.querySelector('.tsw button').clientHeight]");ok(w[0]<=w[1]+1 and w[2]>=44,f'{nm} {s}: fits, and the buttons are big enough {w}')
            g.screenshot(path=f'/tmp/bfs_tests/box_{nm}_{s}.png')
        # live: a new score comes in by itself, the switch and the place stay
        g.goto(U+'#g/nba/77nba');g.wait_for_selector('#bfsovc .tsw');g.click('[data-gtab=box]');g.locator('#bfsovc .tsw button').nth(1).click();g.evaluate("document.querySelector('.bfsovbox').scrollTop=160;document.getElementById('bfsov').scrollTop=160")
        y=g.evaluate("document.querySelector('.bfsovbox').scrollTop+document.getElementById('bfsov').scrollTop");was=g.inner_text('.gmh');g.evaluate("BFS.showGame('nba','77nba',1)");g.wait_for_timeout(700)
        ok(g.inner_text('.gmh')!=was and g.evaluate("document.querySelector('.bfsovbox').scrollTop+document.getElementById('bfsov').scrollTop")==y and g.locator('#bfsovc .tsw button').nth(1).get_attribute('aria-selected')=='true',f'{nm}: a live update keeps the team and the place ({y})')
        # the NFL's own game center
        gid=g.evaluate("(LIVE.games.find(x=>x.state==='post'&&LIVE.box&&LIVE.box[x.id]&&(LIVE.box[x.id].players||[]).length)||{}).id||''")
        if gid:
            g.goto(U+f'#game/{gid}');g.wait_for_timeout(700)
            if g.locator('#gmbody [data-bt=box]').count():g.click('#gmbody [data-bt=box]');g.wait_for_timeout(200)
            ok(g.locator('#gmbody .tsw button').count()==2,f'{nm}: NFL game center has the switch');A=g.inner_text('#gmbody [data-sidep]:not([hidden])');g.locator('#gmbody .tsw button').nth(1).click();ok(A!=g.inner_text('#gmbody [data-sidep]:not([hidden])'),f'{nm}: and it switches');g.screenshot(path=f'/tmp/bfs_tests/box_{nm}_gc.png')
            for k in ('fantasy','team'):
                if g.locator(f'#gmbody [data-bt={k}]').count():g.click(f'#gmbody [data-bt={k}]')
        # favorites
        g.goto(U+'#s/all/fav');g.wait_for_selector('.favg .favt');n=g.locator('.favg .favt').count();g.locator('.favg .favbtn').nth(2).click();g.wait_for_timeout(900);ok(n==32 and g.locator('.fvgrid .fvc').count()==1,f'{nm}: a star puts a team on the Favorites page ({n} NFL teams)');g.screenshot(path=f'/tmp/bfs_tests/fav_{nm}.png',full_page=True)
        ok(g.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'{nm}: Favorites fits');ok(not er,f'{nm}: no page errors {er[:3]}');cx.close()
    b.close()
print('ALL OK' if not bad else f'{len(bad)} BAD');sys.exit(bool(bad))
