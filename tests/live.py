# The Live Desk, with ESPN stood in for: finals and reports show up on the News pages by themselves, and each opens a page written from the box
# score or the report. Off-the-field stories stay out.  python tests/live.py (local.html built, port 8790)
import json,re,sys,datetime,functools
from playwright.sync_api import sync_playwright
U='http://127.0.0.1:8790/local.html';bad=[];now=datetime.datetime.now(datetime.timezone.utc);iso=lambda h:(now-datetime.timedelta(hours=h)).strftime('%Y-%m-%dT%H:%MZ')
def ok(c,m):print(('OK  ' if c else 'BAD ')+m,flush=True);(None if c else bad.append(m))
data=functools.lru_cache(None)(lambda s:json.load(open(f'data/{s}.json')))
PATH={'nba':'nba','nhl':'nhl','mlb':'mlb','wnba':'wnba','eng.1':'epl','college-football':'ncaaf','mens-college-basketball':'ncaam','nfl':'nfl'}
SC={'nba':([30,28,38,22],[31,30,20,27]),'nhl':([0,1,1,1],[2,0,0,0]),'mlb':([0,0,1,0,4,0,0,0,0],[0]*9),'wnba':([20,20,20,22],[20,22,19,20]),'epl':([1,0],[1,0]),'ncaaf':([7,14,10,3],[0,3,0,7]),'ncaam':([35,40],[30,30]),'nfl':([3,7,7,7],[7,10,0,3])}
LD={'nba':[('Points','31'),('Rebounds','11'),('Assists','9')],'nhl':[('Goals','2'),('Assists','1')],'mlb':[('Batting','3-4, HR, 3 RBI')],'nfl':[('Passing Yards','24/33, 287 YDS, 2 TD'),('Rushing Yards','18 CAR, 97 YDS, 1 TD'),('Receiving Yards','9 REC, 122 YDS')]}
ST={'nba':[('Field Goal %','FG%','51'),('Three Point %','3PT%','40'),('Turnovers','TO','12')],'nhl':[('Shots','S','31'),('Hits','HT','20')],'mlb':[('Hits','H','9'),('Home Runs','HR','2')],'nfl':[('Total Yards','totalYards','402'),('Turnovers','turnovers','1'),('3rd down efficiency','x','7-13')],'epl':[('Possession','p','51%'),('SHOTS','s','12'),('ON GOAL','g','4')]}
for a,b in (('wnba','nba'),('ncaam','nba'),('ncaaf','nfl')):LD[a]=LD[b];ST[a]=ST[b]
LD['epl']=[]
def teams(s):D=data(s);return D['order'][5],D['order'][0],D['teams']         # the better team loses at home in some of them
def tm(T,i):return {"id":i,"abbreviation":(T[i].get('ab') or T[i]['n'][:4].upper()),"displayName":T[i]['n'],"shortDisplayName":T[i].get('s') or T[i]['n'],"location":T[i].get('s') or T[i]['n'],"logos":[{"href":""}],"logo":"","color":T[i].get('c')}
def summary(s,eid):
    h,a,T=teams(s);H,A=SC[s];ho=aw=0;pl=[]
    for q,(x,y) in enumerate(zip(H,A)):
        for side,v in (('a',y),('h',x)):
            if not v:continue
            if side=='h':ho+=v
            else:aw+=v
            pl.append({"homeScore":ho,"awayScore":aw,"text":f"Somebody 24 Yd Run (Kicker Kick) ","period":{"number":q+1},"scoringPlay":True})
    cs=[{"homeAway":k,"score":str(sum(v)),"team":tm(T,i),"record":[{"type":"total","summary":"9-6"}],"linescores":[{"displayValue":str(z)} for z in v]} for k,i,v in (('home',h,H),('away',a,A))]
    return {"header":{"competitions":[{"date":iso(4),"competitors":cs,"status":{"type":{"state":"post","shortDetail":"Final/OT" if s=='nhl' else "Final"}}}]},"scoringPlays":pl if s!='nba' else [],"plays":pl,
     "leaders":[{"team":{"id":i},"leaders":[{"name":n,"displayName":n,"leaders":[{"displayValue":v,"athlete":{"id":str(9+j),"displayName":f"{(T[i].get('ab') or T[i]['n'][:4].upper())} Star{j if s in('nfl','ncaaf') else 0}"}}]} for j,(n,v) in enumerate(LD[s])]} for i in (h,a)],
     "boxscore":{"teams":[{"team":{"id":i},"statistics":[{"label":l,"abbreviation":ab,"displayValue":v} for l,ab,v in ST[s]]} for i in (a,h)]},"gameInfo":{"venue":{"fullName":"The Big Building"}}}
def board(s):
    h,a,T=teams(s);H,A=SC[s];c=[{"homeAway":k,"score":str(sum(v)),"winner":sum(v)>sum(w),"team":tm(T,i),"curatedRank":{"current":5}} for k,i,v,w in (('home',h,H,A),('away',a,A,H))]
    return {"events":[{"id":"77"+s,"date":iso(4),"status":{"type":{"state":"post","completed":True,"shortDetail":"Final"}},"competitions":[{"competitors":c}]}]}
@functools.lru_cache(None)
def star(s):
    try:p=next(p for p in json.load(open(f'data/pr_{s}.json'))['players'] if p.get('e'));return p['n'],p['e'],p['ti']
    except Exception:return 'Somebody',None,None
def news(s):
    n,e,t=star(s);c=[{"type":"athlete","athleteId":e},{"type":"team","teamId":t,"team":{"abbreviation":t}}] if e else []
    A=[(f"Sources: {n} agrees to a contract extension",.4,c),(f"{n} arrested after a night out",.2,c),("Best bets and odds for tonight",.3,[]),("Two teams complete a trade of starters",6,[]),(f"{n} is out for the season",30,c)]
    return {"articles":[{"id":str(100+i),"headline":h,"description":"","published":iso(x),"byline":"A Reporter","type":"Story","categories":k,"images":[],"links":{"web":{"href":f"https://www.espn.com/{s}/story/_/id/{100+i}/x"}}} for i,(h,x,k) in enumerate(A)]}
only=sys.argv[1:] or ['desktop','phone']
with sync_playwright() as p:
    b=p.chromium.launch()
    for nm,o in (('desktop',dict(viewport={'width':1240,'height':860})),('phone',dict(viewport={'width':390,'height':780},has_touch=True,is_mobile=True))):
        if nm not in only:continue
        cx=b.new_context(service_workers='block',**o);g=cx.new_page();g.set_default_timeout(15000);er=[];g.on('pageerror',lambda e:er.append(str(e)[:200]));extra=[]
        cnt={}
        def route(r):
            u=r.request.url;m=re.search(r'sports/\w+/([\w.-]+)/(summary|scoreboard|news)(?:\?event=(\w+))?',u)
            if m:cnt[m[2]]=cnt.get(m[2],0)+1
            if m and m[1] in PATH:
                s=PATH[m[1]]
                if m[2]=='summary':return r.fulfill(json=summary(s,m[3]))
                if m[2]=='scoreboard':return r.fulfill(json=board(s))
                N=news(s)
                if s=='nba' and extra:N['articles'].insert(0,dict(N['articles'][0],id='900',headline=extra[0],published=iso(0)))
                return r.fulfill(json=N)
            return r.continue_() if '127.0.0.1' in u else r.abort()
        def safe(r):
            try:route(r)
            except Exception as e:
                if len(oops)<3:oops.append(f'{type(e).__name__} {str(e)[:120]}')
                try:r.abort()
                except Exception:pass
        oops=[];g.route('**/*',safe);txt=lambda sel:g.inner_text(sel)
        g.goto(U+'#s/all/news');g.wait_for_selector('#ndesk .ldr');t=txt('#ndesk');ok('Breaking' in t and 'arrested' not in t and 'Best bets' not in t,f'{nm}: the front page has the desk ({g.locator("#ndesk .ldr").count()} items), without off-field stories')
        ok(g.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'{nm}: it fits');g.screenshot(path=f'/tmp/bfs_tests/desk_{nm}.png')
        for s in ('nfl','nba','nhl','mlb','wnba','ncaaf','ncaam','epl'):
            g.goto(U+f'#s/{s}/news');g.wait_for_timeout(300);g.wait_for_selector(f'#ndesk .ldr[href="#recap/{s}/77{s}"]')
            g.click(f'#ndesk .ldr[href="#recap/{s}/77{s}"]');g.wait_for_selector('#bfsovc article h1');t=txt('#bfsovc');w=g.evaluate("[document.querySelector('.bfsovbox').scrollWidth,document.querySelector('.bfsovbox').clientWidth]")
            ok(len(t.split())>70 and not re.search(r'undefined|NaN|\bnull\b|\[object| the the |\.\.|  ,',t) and w[0]<=w[1]+1,f'{nm} {s}: the recap reads right ({len(t.split())} words)')
            if nm=='desktop':print('   '+'\n   '.join(x for x in t.split('\n') if x.strip()))
            if s in('nfl','epl'):g.screenshot(path=f'/tmp/bfs_tests/recap_{nm}_{s}.png')
            g.goto(U+f'#wire/{s}/100');g.wait_for_selector('#bfsovc article :text("ESPN reports")');t=txt('#bfsovc');ok('ESPN reports' in t and not re.search(r'undefined|NaN|\bnull\b|\[object',t),f'{nm} {s}: the report page')
            if nm=='desktop' and s in('nfl','nba','epl'):print('   '+'\n   '.join(x for x in t.split('\n') if x.strip()));g.screenshot(path=f'/tmp/bfs_tests/wire_{nm}_{s}.png')
        # something breaks while the page is open
        g.goto(U+'#s/nba/news');g.wait_for_selector('#ndesk .ldr');extra.append('A star signs with a new team');g.evaluate("(()=>{const h=BFS.headlines;BFS.headlines=(s,n)=>h(s,n,0);BFS.desk(null)})()");g.wait_for_selector('#ndesk .ldr.new');ok('A star signs' in txt('#ndesk .ldr.new'),f'{nm}: a new report shows up by itself')
        ok(cnt.get('scoreboard',0)<900,f'{nm}: requests {cnt}');ok(not er and not oops,f'{nm}: no page errors {er[:3]} {oops}');cx.close()
    b.close()
print('ALL OK' if not bad else f'{len(bad)} BAD');sys.exit(bool(bad))
