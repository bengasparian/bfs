# The awkward moments of the 3D games, each one a fault somebody found once: the last shot of a game at 0:00, a pause while something is about to
# happen, a window that loses the keyboard, a controller pulled out in the middle of a shot, players who load after their game was closed, a visitor
# who asked for less motion, a computer that was slow one afternoon.
#   moments.py [name ...]   needs the page on port 8790 like pad.py
import sys,os
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright
from slow import slow,WORKERS
HOST='http://127.0.0.1:8790';URL=HOST+'/tests/game.html?';S='window.__bfs3dCur'
FAKE=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'pad.py'),encoding='utf-8').read().split('FAKE="""')[1].split('"""')[0].replace('%s','Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)')
def go(pg,q):
    "(with k= in the address the game starts at once, without its start screen)"
    pg.goto(URL+q+'&q=0');pg.wait_for_function(f'{S}&&{S}.onFrame&&{S}.t>.5');pg.mouse.click(5,300)
def until(pg,js,t=30000):
    try:pg.wait_for_function(js,timeout=t);return True
    except Exception:return False
HG=S+'.state().g';MINE=f"{HG}&&{HG}.turn===0&&{HG}.mode==='ball'&&{HG}.live&&!{HG}.clear&&!{HG}.shot"
def hoops(pg):
    go(pg,'g=hoops&k=classic&lv=2');until(pg,f"{S}.state&&{S}.state()&&{HG}&&{HG}.live")
def buzzer(pg,ok):
    "the clock runs out while the last shot is in the air: the game ends and the result comes"
    for how,w in (('early',120),('in time',560)):
        hoops(pg);until(pg,MINE,60000)
        # his team leads, the ball is in his hands, he shoots, and the clock runs out while it flies
        pg.evaluate(f"()=>{{const g={HG};g.s[0]=9;g.s[1]=4;g.T=.3}}");pg.evaluate(S+".act.down()");up=pg.evaluate(f"!!{HG}.shot");pg.wait_for_timeout(w);pg.evaluate(S+".act.up()")
        ok(f'a shot let go {how} at 0:00 ends the game (a shot was up: {up})',up and until(pg,'window.__done!==null',30000))
def pause(pg,ok):
    "whatever is due in a second waits while the game is paused, and comes after it"
    hoops(pg);pg.evaluate(f"()=>{{window.hit=0;{S}.after(()=>window.hit=1,700)}}");pg.keyboard.press('KeyP');pg.wait_for_timeout(1500);ok('nothing happens in a paused game',pg.evaluate('hit')==0 and pg.evaluate(S+'.paused'))
    ok('what lies behind the pause cannot be reached',pg.evaluate("(()=>{const p=document.querySelector('.a3pause');return !!p&&[...p.parentNode.children].every(e=>e===p||e.matches('.padh')||e.inert)})()"))
    for _ in range(12):pg.keyboard.press('Tab')
    ok('Tab stays in the pause screen',pg.evaluate("!document.activeElement||document.activeElement===document.body||!!document.activeElement.closest('.a3pause')"))
    pg.evaluate(S+'.pause(false)');ok('it happens after the pause',until(pg,'hit===1',4000));ok('and everything can be used again',pg.evaluate("!document.querySelector('.pgstage [inert]')"))
    ok('a sound that comes in a pause stays quiet',pg.evaluate("async()=>{const C=await import('/web3d/core.js');C.SND.init();const s=window.__bfs3dCur;s.pause(true);const q=C.SND.init();s.pause(false);return q===null&&C.SND.init()!==null}"))
def fake(pg,ok):
    "a pump fake with a man right in front of you: he bites, and nothing breaks"
    hoops(pg);until(pg,MINE,60000);r=pg.evaluate(f"()=>{{const g={HG};g.B.x=g.A.x*.86;g.B.z=g.A.z*.86;g.B.fk=0;g.fakes=0;const n=Math.hypot(g.A.x-g.B.x,g.A.z-g.B.z);{S}.act2.down();return [n,g.A.kind,g.B.fk,g.fakes]}}");ok(f'how far off, what he does, how soon the other bites: {r}',r[0]<2.3 and r[1]=='fake' and r[2]>0 and r[3]==2)
def blur(pg,ok):
    "another window takes the keyboard: the game waits, and no key stays pressed"
    hoops(pg);pg.keyboard.down('ArrowRight');pg.wait_for_timeout(200);a=pg.evaluate(S+'.axis().x');pg.evaluate("()=>{dispatchEvent(new Event('blur'))}");ok('it pauses',pg.evaluate(S+'.paused'));pg.evaluate(S+'.pause(false)');b=pg.evaluate(S+'.axis().x');pg.keyboard.up('ArrowRight')
    ok('and goes on',not pg.evaluate(S+'.paused'));ok(f'a held arrow is let go ({a} to {b})',a>0 and b==0)
def plug(pg,ok):
    "the controller comes out in the middle of a shot: the game stands still before anything is let go"
    pg.add_init_script(FAKE);hoops(pg);pg.evaluate('PADS.plug()');pg.wait_for_timeout(400);pg.evaluate("PADS.b(13,1)");pg.wait_for_timeout(150);pg.evaluate("PADS.b(13,0)");pg.wait_for_timeout(200)
    up=False
    for k in (2,0,1):
        until(pg,MINE,60000);pg.evaluate(f'PADS.b({k},1)')
        if until(pg,f"{HG}.shot&&!{HG}.shot.done",2500):up=True;break
        pg.evaluate(f'PADS.b({k},0)');pg.wait_for_timeout(300)
    pg.evaluate('PADS.pull()');pg.wait_for_timeout(700);ok('a shot was on its way',up);ok('it pauses',pg.evaluate(S+'.paused'));ok('the shot is still in his hands',pg.evaluate(f"!!{HG}.shot&&!{HG}.shot.done"))
def late(pg,ok):
    "players who finish loading after their game was closed are nobody's: no game may bump into them"
    pg.goto(URL+'g=hoops&k=classic&lv=2&q=0');pg.wait_for_function(f'{S}&&{S}.onFrame&&{S}.t>.5');r=pg.evaluate("""async()=>{const C=await import('/web3d/core.js');const p=C.player('basketball','#123456','#ffffff');window.__bfs3dCur.stop();await p;const n=C.crewSize();
      const S=await C.stage(document.getElementById('st'),{game:'x'});const b=await C.player('basketball','#123456','#ffffff');const m=C.crewSize();C.forget(b);const k=C.crewSize();S.stop();return [n,m,k,C.crewSize()]}""");ok(f'late 0, there 1, let go 0, after the game 0: {r}',r==[0,1,0,0])
def calm(pg,ok):
    "less motion: no shaking picture and no confetti for somebody who asked for that, and both for everybody else"
    for want in (True,False):
        pg.emulate_media(reduced_motion='reduce' if want else 'no-preference');hoops(pg)
        n=pg.evaluate(f"""()=>{{const s={S},T=[];const k=()=>{{let n=0;s.scene.traverse(()=>n++);return n}};const a=k();s.confetti(s.camera.position.clone(),140);return k()-a}}""");ok(f'{"no confetti" if want else "confetti"} ({n})',(n==0)==want)
def quality(pg,ok):
    "a computer that was slow once is asked again after two days, then after four, and so on"
    pg.goto(HOST+'/tests/game.html?g=none');r=pg.evaluate("""async()=>{const {again}=await import('/web3d/quality.js'),d=864e5,n=Date.now();return [again({p:'full',l:2}),again({p:'direct',l:1}),again({p:'direct',at:n-d,n:1}),again({p:'direct',at:n-3*d,n:1}),again({p:'direct',at:n-3*d,n:2}),again({p:'direct',at:n-5*d,n:2})]}""");ok(f'its time has come, or not: {r}',r==[False,True,False,True,False,True])
T=dict(buzzer=buzzer,pause=pause,fake=fake,blur=blur,plug=plug,late=late,calm=calm,quality=quality)
def run(n):
    with sync_playwright() as p:
        b=p.chromium.launch(args=['--use-angle=d3d11','--ignore-gpu-blocklist'] if os.name=='nt' else []);cx=b.new_context(viewport={'width':1100,'height':680});cx.set_default_timeout(60000);pg=slow(cx.new_page());er=[];R=[]
        if n!='quality':pg.on('pageerror',lambda e:er.append(str(e)[:260]))
        # (the address with a refused sign-in service is left out: nothing here needs the internet)
        pg.route('**/*',lambda r:r.continue_() if '127.0.0.1' in r.request.url else r.abort())
        try:T[n](pg,lambda t,v:R.append((t,bool(v))))
        except Exception as e:er.append('TEST '+str(e)[:300])
        b.close();return n,R,er
if __name__=='__main__':
    bad=0
    with ThreadPoolExecutor(WORKERS or 3) as ex:
        for n,R,er in ex.map(run,sys.argv[1:] or list(T)):
            print(n,'·',T[n].__doc__);bad+=bool(er)
            for t,v in R:print('  ','OK ' if v else 'BAD',t);bad+=not v
            if er:print('   ERRORS',er[:3])
    print('BAD' if bad else 'ALL OK');sys.exit(bool(bad))
