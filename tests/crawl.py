# crawl.py [local.html] [ph|dt]: open every page of the site at phone and desktop size; collect script errors, NaN/undefined text, sideways overflow, empty panes
import sys,re,json
from playwright.sync_api import sync_playwright
U="http://127.0.0.1:8790/"+(sys.argv[1] if len(sys.argv)>1 else "local.html")
SP=['nba','nhl','nfl','mlb','wnba','ncaaf','ncaam','epl','laliga','bund','seriea','ligue1','mls','ucl','mma','boxing']
R=['','#players','#players/values','#live','#news','#community','#league','#draft','#draft/guide','#help/calls','#help/trends','#help/trends/bs','#help/trends/use','#help/trends/proof','#help/matchups','#help/matchups/def','#help/matchups/sched','#help/tg','#help/mta','#help/bet','#help/tips','#learn','#learn/sources','#s/play/games','#scores','#privacy','#terms']
BAD=re.compile(r'\bNaN\b|\bundefined\b|\[object|\bnull\b|Infinity')
OK=re.compile(r'Failed to (load|fetch)|net::|CORS|blocked by|Access to|live scores \(ESPN\)|news feed',re.I)
with sync_playwright() as p:
    b=p.chromium.launch();out=[]
    for w,h,n in [x for x in((390,844,'ph'),(1280,860,'dt')) if len(sys.argv)<3 or x[2]==sys.argv[2]]:
        pg=b.new_page(viewport={"width":w,"height":h});er=[]
        pg.on("pageerror",lambda e:er.append('ERR '+str(e)[:200]));pg.on("console",lambda m:er.append(m.type+' '+m.text[:200]) if m.type in('error','warning') and not OK.search(m.text) else None)
        pg.goto(U);pg.wait_for_timeout(2500)
        subs=pg.evaluate("""()=>{const o={};if(window.BFS&&BFS.SP)for(const k in BFS.SP)o[k]=1;return Object.keys(o)}""")
        routes=list(R)
        for s in SP: routes+=[f'#s/{s}']+[f'#s/{s}/{x}' for x in('power','odds','inj','pr','scores','standings','fantasy','leaders','news','awards','stats','rankings','teams','table','props')]
        seen=set()
        for r in routes:
            er.clear();pg.evaluate(f"location.hash={json.dumps(r)}");pg.wait_for_timeout(350)
            try: pg.wait_for_function("()=>!/^\\s*Loading/.test((document.querySelector('#hubbody')||{innerText:''}).innerText)||document.body.dataset.tab!=='hub'",timeout=5000)
            except Exception: pass
            q=pg.evaluate("""()=>{const v=document.querySelector('main')||document.body;const t=v.innerText;const d=document.documentElement;
              let wide=[];if(d.scrollWidth>innerWidth+1)wide=[...document.querySelectorAll('main *')].filter(e=>{const b=e.getBoundingClientRect();return b.width&&b.right>innerWidth+2}).slice(0,3).map(e=>e.tagName+'.'+e.className);
              return {t,over:d.scrollWidth-innerWidth,wide,h:location.hash,ov:(document.querySelector('#bfsovc')||{innerText:''}).innerText}}""")
            t=q['t']+' '+q['ov'];key=(q['h'],len(t))
            m=[t[max(0,x.start()-40):x.end()+30].replace('\n',' ') for x in BAD.finditer(t)][:2]
            if er or m or q['over']>1 or (len(t)<60 and 'standings' not in r and 'scores' not in r): out.append((n,r,q['h'],list(dict.fromkeys(er))[:3],m,q['over'] if q['over']>1 else '',q['wide'],len(t)))
        pg.close()
    print('problems',len(out));[print(x) for x in out[:40]]
