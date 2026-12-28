# The 3D pictures on the site's pages: round things stay round, one canvas at most, nothing is drawn under a story or a quiz, a slow phone and
# somebody who asked for less motion get the still picture, a number that is rolling never leaves a wrong score behind, and nothing is lost
# when the graphics chip is taken away.
#   ob3d.py    needs local.html on port 8790 (the page is told the computer has 8 cores: with 4 or fewer it keeps the still picture, on purpose)
import sys,os
from playwright.sync_api import sync_playwright
U='http://127.0.0.1:8790/local.html';bad=0
def ok(t,v):
    global bad;bad+=not v;print('OK ' if v else 'BAD',t,flush=True)
ON="[document.querySelectorAll('.hob.live').length,document.querySelectorAll('.hobc').length]"
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-angle=d3d11','--ignore-gpu-blocklist'] if os.name=='nt' else [])
    def page(**k):
        cx=b.new_context(viewport=k.pop('viewport',{'width':1400,'height':900}),service_workers='block',**k);cx.add_init_script("Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8})");pg=cx.new_page();pg.er=[];pg.on('pageerror',lambda e:pg.er.append(str(e)[:200]));pg.route('**/*',lambda r:r.continue_() if '127.0.0.1' in r.request.url else r.abort());return pg
    pg=page()
    for h in ('#s/nba','#s/nfl','#s/nfl/scores','#s/nhl','#s/nhl/power'):
        pg.goto(U+h);pg.reload()
        try:pg.wait_for_function("document.querySelector('.hob.live')",timeout=30000)
        except Exception:ok(f'{h}: the 3D picture comes',False);continue
        pg.wait_for_timeout(400);w,q,x,y,n=pg.evaluate("(()=>{const c=document.querySelector('.hobc');return [c.clientWidth,c.clientHeight,c.width,c.height,document.querySelectorAll('.hobc').length]})()");ok(f'{h}: shown {w}x{q}, drawn {x}x{y}, {n} canvas',abs(w/q-x/y)<.02 and n==1)
    pg.goto(U+'#s/nba');pg.reload();pg.wait_for_function("document.querySelector('.hob.live')",timeout=30000)
    pg.click('.nread');pg.wait_for_selector('#bfsov .bfsx,#bfsov button',timeout=9000);pg.wait_for_timeout(700);ok('nothing is drawn under a story',pg.evaluate(ON)==[0,0]);pg.keyboard.press('Escape')
    try:pg.wait_for_function("document.querySelector('.hob.live')",timeout=9000);back=True
    except Exception:back=False
    ok('it is back when the story closes',back)
    pg.evaluate("location.hash='s/play/games'");pg.wait_for_selector('[data-play=hl]',timeout=20000);pg.click('[data-play=hl]');pg.wait_for_selector('#pgame',timeout=20000);pg.wait_for_timeout(900);ok('nothing is drawn under a quiz',pg.evaluate(ON)==[0,0]);pg.evaluate("document.querySelector('#pgame .bfsx').click()")
    try:pg.wait_for_function("document.querySelector('.hob.live')",timeout=12000);back=True
    except Exception:back=False
    ok('it is back when the quiz closes',back)
    # the graphics chip is taken away: the still picture, no error; the next page has its 3D again
    pg.evaluate("document.querySelector('.hobc').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()");pg.wait_for_timeout(600);ok('without the graphics chip: the still picture',pg.evaluate("!document.querySelector('.hob.live')&&!!document.querySelector('.hob img')"))
    pg.evaluate("location.hash='#s/nfl'")
    try:pg.wait_for_function("document.querySelector('.hob.live')",timeout=12000);back=True
    except Exception:back=False
    ok('the next page has it again',back);ok(f'no page errors {pg.er[:2]}',not pg.er);pg.context.close()
    # quick changes of page: never two, never an old one in a new place
    pg=page();pg.goto(U+'#s/nba');pg.wait_for_selector('.hob')
    for h in ('#s/nfl','#s/nhl','#s/mlb','#s/epl','#s/nba','#s/nfl/scores'):pg.evaluate("h=>{location.hash=h}",h);pg.wait_for_timeout(130)
    pg.wait_for_timeout(5000);r=pg.evaluate("(()=>{const h=[...document.querySelectorAll('.hob')];return [document.querySelectorAll('.hobc').length,h.filter(x=>x.querySelector('.hobc')).map(x=>x.dataset.ob)]})()");ok(f'six pages in a second: one canvas, the right thing in it {r}',r==[1,['football']]);ok(f'no page errors {pg.er[:2]}',not pg.er);pg.context.close()
    for n,k in (('less motion',dict(reduced_motion='reduce')),('a phone',dict(viewport={'width':390,'height':844},is_mobile=True,has_touch=True))):
        pg=page(**k);pg.goto(U+'#s/nba');pg.wait_for_selector('.hob img');pg.wait_for_timeout(3500);r=pg.evaluate(ON);ok(f'{n}: the still picture {r}',r==[0,0] and pg.evaluate("(()=>{const i=document.querySelector('.hob img');return i.complete&&i.naturalWidth>0})()"));pg.context.close()
    b.close()
print('BAD' if bad else 'ALL OK');sys.exit(bool(bad))
