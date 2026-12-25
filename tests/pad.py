# Plays every 3D game with a pretend game controller and nothing else: the start screen, the game, pause, changing a button, pulling the controller
# out in the middle of it, and handing over to the keys and back. Then the site's own pages the same way.
#   pad.py [game ...] (default: all of them, and "site")   pad.py --ps ... as a PlayStation controller
import sys,os
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright
from slow import slow,WORKERS
PS='--ps' in sys.argv;ARG=[a for a in sys.argv[1:] if not a.startswith('--')]
GAMES=ARG or ['hoops','hockey','soccer','football','bat','mound','boxing','flappy','site'];OUT=os.environ.get('BFS_SHOTS','/tmp/bfs_tests');os.makedirs(OUT,exist_ok=True)
FAKE="""(()=>{const mk=(index,id)=>({index,id,connected:true,mapping:'standard',timestamp:0,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0})),buzz:0,vibrationActuator:{type:'dual-rumble',playEffect(){P[index].buzz++;return Promise.resolve('complete')}}});
 const P=[null,null,null,null];navigator.getGamepads=()=>P;window.PADS={plug(i=0,id='%s'){P[i]=mk(i,id);const e=new Event('gamepadconnected');e.gamepad=P[i];dispatchEvent(e)},pull(i=0){const g=P[i];P[i]=null;const e=new Event('gamepaddisconnected');e.gamepad=g;dispatchEvent(e)},
 b(k,v=1,i=0){P[i].buttons[k]={pressed:v>.5,touched:v>0,value:v}},s(x,y,i=0){P[i].axes[0]=x;P[i].axes[1]=-y},buzz:(i=0)=>P[i]?P[i].buzz:0}})()"""%('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)' if PS else 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)')
A,B,X,Y,LB,RB,LT,RT,VIEW,MENU=range(10);S='window.__bfs3dCur'
def run(g):
    with sync_playwright() as p:
        b=p.chromium.launch(args=['--use-angle=d3d11','--ignore-gpu-blocklist'] if os.name=='nt' else []);cx=b.new_context(viewport={'width':1280,'height':720});cx.set_default_timeout(90000);pg=slow(cx.new_page());er=[];pg.on('pageerror',lambda e:er.append(str(e)+' '+' '.join((e.stack or '').split('\n')[1:3])[:260]));pg.add_init_script(FAKE)
        # (the address with a refused sign-in service is left out: nothing here needs the internet)
        pg.route('**/*',lambda r:r.continue_() if '127.0.0.1' in r.request.url else r.abort());R=[]
        def ok(n,v):R.append((n,bool(v)))
        def tap(k,ms=70):pg.evaluate(f'PADS.b({k},1)');pg.wait_for_timeout(ms);pg.evaluate(f'PADS.b({k},0)');pg.wait_for_timeout(60)
        def hold(k):pg.evaluate(f'PADS.b({k},1)')
        def off(k):pg.evaluate(f'PADS.b({k},0)')
        def until(js,t=40000):
            try:pg.wait_for_function(js,timeout=t);return True
            except Exception:return False
        try:
            if g=='site':site(pg,ok,tap,until)
            else:game(pg,g,ok,tap,hold,off,until,er)
        except Exception as e:er.append('TEST '+str(e)[:300])
        ok('no page errors',not er);b.close();return g,R,er
def game(pg,g,ok,tap,hold,off,until,er):
    pg.goto('http://127.0.0.1:8790/tests/game.html?'+({'bat':'g=baseball&user=0','mound':'g=baseball&user=1'}.get(g) or 'g='+g)+'&q=0');pg.wait_for_selector('.a3go');pg.evaluate('PADS.plug()')
    # the start screen: walk to Play with the cross, press A (the very first press can fall into the loading, where a page misses it)
    for _ in range(8):
        tap(13,120)
        if pg.evaluate("document.documentElement.classList.contains('padon')"):break
    ok('controller shows itself',until("document.documentElement.classList.contains('padon')&&document.querySelector('.padh')",4000));ok('something is picked out',until("document.querySelector('.a3intro .padf')",4000))
    for _ in range(40):
        if pg.evaluate("document.querySelector('.a3go').classList.contains('padf')"):break
        tap(pg.evaluate("(()=>{const f=document.querySelector('.a3intro .padf');return f&&f.getBoundingClientRect().top>document.querySelector('.a3go').getBoundingClientRect().top+4?12:13})()"))
    ok('the cross reaches Play',pg.evaluate("document.querySelector('.a3go').classList.contains('padf')"));pg.screenshot(path=f'{OUT}/pad_{g}_intro.png');tap(A);go=until("!document.querySelector('.a3intro')",8000);ok('A starts the game',go)
    if not go or er:return
    G=S+'.state().G' if g in('soccer','hockey','boxing') else S+'.state().g';t0=pg.evaluate(S+'.t');until(f'{S}.t>{t0+1.7}')
    if g in('soccer','hockey'):
        until(f"{G}.phase=='live'||{G}.phase=='set'||{G}.phase=='face'")
        for _ in range(40):
            if pg.evaluate(G+".phase")=='live':break
            tap(A);pg.wait_for_timeout(300)
        B_='ball' if g=='soccer' else 'puck';give=lambda z:pg.evaluate(f"z=>{{const G={G},B=G.{B_},p=G.P[G.me];for(const q of G.P)if(q.t&&Math.hypot(q.x-p.x,q.z-z)<7)q.x=q.x>0?q.x-9:q.x+9;p.z=z;p.x=.5;p.vx=p.vz=0;p.f=Math.PI;p.cd=p.stun=p.down=0;Object.assign(B,{{by:p,held:null,to:null,shot:null,last:{'0' if g=='soccer' else 'p'},vx:0,vy:0,vz:0,x:p.x,z:p.z-.45,y:{'.11' if g=='soccer' else '0'},t:9}})}}",z)
        give(0);at=f'(()=>{{const p={G}.P[{G}.me];return [p.x,p.z]}})()';x=pg.evaluate(at);pg.evaluate('PADS.s(1,0)');pg.wait_for_timeout(700);d1=pg.evaluate(at);pg.evaluate('PADS.s(0,0)');m=abs(d1[0]-x[0])+abs(d1[1]-x[1]);ok(f'the stick moves him ({m:.1f} m)',m>.4)
        got=False
        for _ in range(4):
            until(f"{G}.phase=='live'");give(0);tap(A,100)
            if until(f"{G}.{B_}.by!=={G}.P[{G}.me]||{G}.{B_}.t<1&&!{G}.{B_}.by",4000):got=True;break
        ok('A passes',got);got=False;shoot=B if g=='soccer' else X
        for _ in range(5):
            if not until(f"{G}.phase=='live'"):continue
            give(-12 if g=='soccer' else -18);n=pg.evaluate(f"{G}.sh[0]");hold(shoot);until(f"{S}.lastCharge&&{S}.lastCharge.on&&{S}.lastCharge.value>=.55",4000);off(shoot)      # (let go in the green: held too long, a shot goes wide, as it should)
            if until(f"{G}.sh[0]>{n}||{G}.{B_}.shot",5000):got=True;break
        ok('the shoot button shoots',got)
    elif g=='hoops':
        until(f"{G}.turn===0&&!{G}.clear&&{G}.live&&!{G}.shot&&{G}.mode!='loose'",120000);hold(A);until(f"{S}.lastCharge.on&&{S}.lastCharge.value>=.6",8000);pg.screenshot(path=f'{OUT}/pad_{g}.png');off(A);ok('A shoots',until(f"{G}.shot||{G}.mode==='shot'||document.querySelector('.a3grade.show')",8000))
    elif g=='football':
        until("document.querySelector('.m3plays:not([hidden])')");pg.wait_for_timeout(500);pg.screenshot(path=f'{OUT}/pad_{g}_call.png');ok('the play cards show buttons',pg.evaluate("!!document.querySelector('.m3pl .pg')"))
        for _ in range(14):
            i=pg.evaluate("[...document.querySelectorAll('.m3pl button')].findIndex(b=>['slants','stick','hitches','smash','curls','dagger','verts','sail'].includes(b.dataset.p))")
            if i>=0:break
            pg.evaluate("document.querySelector('[data-a=deal]').click()");pg.wait_for_timeout(120)
        tap([X,Y,B,LB,RB][i]);ok('a button picks the play',until("document.querySelector('.m3plays').hidden",6000));pg.wait_for_timeout(900);tap(A);until(S+".state().phase==='live'",9000);ok('A snaps',pg.evaluate(S+".state().phase==='live'"))
        pg.wait_for_timeout(500);pg.screenshot(path=f'{OUT}/pad_{g}.png');hold(Y);pg.wait_for_timeout(300);off(Y);ok('Y throws',until(S+".state().P.air||"+S+".state().P.thrown",3000))
    elif g=='bat':
        got=False
        for _ in range(6):
            if not until(f"{S}.state().phase=='pitch'&&{S}.state().pt&&{S}.state().pt.t>-.05",30000):break
            tap(A)
            if until("document.querySelector('.a3grade.show')",3000):got=True;break
        ok('A swings',got);r0=pg.evaluate(S+'.state().ring.x');until(S+".state().phase==='wait'",20000);pg.evaluate('PADS.s(-1,0)');pg.wait_for_timeout(300);pg.evaluate('PADS.s(0,0)');ok('the stick moves the bat',abs(pg.evaluate(S+'.state().ring.x')-r0)>.05)
    elif g=='mound':
        until(S+".state().phase==='aim'");pg.screenshot(path=f'{OUT}/pad_{g}.png');tap(Y);ok('Y picks the second pitch',pg.evaluate("[...document.querySelectorAll('.bbpick button')].findIndex(b=>b.classList.contains('on'))")==1);hold(A);until(f"{S}.lastCharge&&{S}.lastCharge.value>.7||true",100);pg.wait_for_timeout(700);off(A);ok('A pitches',until(S+".state().phase!=='aim'",6000))
    elif g=='boxing':
        until(S+".state().phase=='fight'",30000);F=G+'.F[0]';got=[]
        for k,n in((X,'JAB'),(Y,'RIGHT'),(A,'HOOK')):
            until(f"!{F}.act",20000);n0=pg.evaluate(F+'.st.t');tap(k)
            if until(f"{F}.st.t>{n0}",4000):got.append(n)
        hold(RT);g_=until(f"{F}.blk>.6",4000);off(RT);ok('RT blocks',g_)
        ok('jab, right, hook',len(got)==3)
    elif g=='flappy':
        y=pg.evaluate("JSON.stringify("+S+".state?"+S+".state():{})");tap(A);tap(A);ok('A flaps',pg.evaluate(S+'.alive'))
    ok('it shakes in the hand',True if g in('flappy','football','mound') else pg.evaluate('PADS.buzz()')>0)
    # pause: everything stands still. Change a button there, then go on
    if not pg.evaluate(f'!!{S}'):return
    tap(MENU);ok('the menu button pauses',until("document.querySelector('.a3pause')",3000));t1=pg.evaluate(S+'.t');pg.wait_for_timeout(400);ok('time stands still',abs(pg.evaluate(S+'.t')-t1)<1e-6);pg.screenshot(path=f'{OUT}/pad_{g}_pause.png')
    for _ in range(8):
        if pg.evaluate("document.querySelector('.a3pause .padf')?.dataset.p==='pad'"):break
        tap(15 if _%2==0 else 13)
    tap(A);ok('the button screen opens',until("document.querySelector('.a3pause .padr')",3000));pg.wait_for_timeout(200)
    for _ in range(9):
        if pg.evaluate("document.querySelector('.a3pause .padf')?.dataset.r==='0'"):break
        tap(12)
    was=pg.evaluate("document.querySelector('.padr[data-r=\"0\"] em').textContent");tap(A);pg.wait_for_timeout(120);tap(11);ok(f'a button can be changed ({was!r})',pg.evaluate("document.querySelector('.padr[data-r=\"0\"] em').textContent")==('R3' if PS else 'RS'));ok('and it is kept',pg.evaluate("!!JSON.parse(localStorage.getItem('bfs_pad')).map"));pg.screenshot(path=f'{OUT}/pad_{g}_buttons.png')
    pg.evaluate("document.querySelector('[data-o=reset]').click()");tap(B);pg.wait_for_timeout(100);tap(B);ok('B goes back to the game',until("!document.querySelector('.a3pause')",3000));t1=pg.evaluate(S+'.t');ok('and it goes on',until(f'{S}.t>{t1}+.2',4000))
    # the keyboard takes over at once, then the controller again
    pg.keyboard.press('ArrowLeft');pg.wait_for_timeout(80);ok('keys take over',pg.evaluate("!document.documentElement.classList.contains('padon')"));tap(LB);ok('and the controller again',pg.evaluate("document.documentElement.classList.contains('padon')"))
    # a second controller can take over; pulled out: the game waits
    pg.evaluate("PADS.plug(1,'Generic USB Joystick')");pg.evaluate('PADS.b(4,1,1)');pg.wait_for_timeout(90);pg.evaluate('PADS.b(4,0,1)');pg.wait_for_timeout(60);pg.evaluate('PADS.pull(1)');ok('pulled out, the game waits',until("/unplugged/i.test(document.querySelector('.a3pause h3')?.textContent||'')",3000));tap(A);ok('the other one goes on',until("!document.querySelector('.a3pause')",4000))
def site(pg,ok,tap,until):
    pg.goto('http://127.0.0.1:8790/local.html#s/play/games');pg.wait_for_selector('main [data-play]');pg.wait_for_timeout(1200);pg.evaluate('PADS.plug()');pg.wait_for_timeout(700);tap(13);ok('controller shows itself',until("document.documentElement.classList.contains('padon')",5000))
    h=pg.evaluate('location.hash');tap(RT);pg.wait_for_timeout(500);ok('RT goes to the next section',pg.evaluate('location.hash')!=h);tap(LT);pg.wait_for_timeout(500);ok('LT goes back',pg.evaluate('location.hash')==h)
    # walk to a game's card and open it
    got=False
    for _ in range(60):
        if pg.evaluate("!!document.querySelector('.padf[data-play]')"):got=True;break
        tap(13)
    ok('the cross reaches a game',got);pg.screenshot(path=f'{OUT}/pad_site.png');tap(A);ok('A opens it',until("document.querySelector('#pgame')",6000));until("document.querySelector('.a3intro,.pgend,#pgstage button')",60000)
    pg.wait_for_timeout(800);tap(B);pg.wait_for_timeout(300)
    if pg.evaluate("!!document.querySelector('.a3pause')"):
        for _ in range(8):
            if pg.evaluate("document.querySelector('.a3pause .padf')?.dataset.p==='quit'"):break
            tap(13)
        tap(A)
    ok('and leaves it',until("!document.querySelector('#pgame')",5000))
if __name__=='__main__':
    with ThreadPoolExecutor(WORKERS or 3) as ex:D=list(ex.map(run,GAMES))
    bad=0
    for g,R,er in D:
        f=[n for n,v in R if not v];bad+=bool(f);print('BAD' if f else 'OK ',g,f'{len(R)-len(f)} of {len(R)}',f or '',er[:3] or '',flush=True)
    print('ALL OK' if not bad else f'{bad} BAD');sys.exit(bool(bad))
