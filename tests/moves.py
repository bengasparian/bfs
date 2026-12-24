# The skill moves and the body button, in every game that has them, on the keys, on glass and on a pretend controller: does the input do something in the
# rules, and does nothing break?   python tests/moves.py [game ...]
import sys,os
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright
ARG=[a for a in sys.argv[1:] if not a.startswith('--')];GAMES=ARG or ['hoops','one','football','hockey','soccer','boxing','baseball'];S='window.__bfs3dCur'
PADS="""(()=>{const P=[null,null,null,null];navigator.getGamepads=()=>P;window.PADS={plug(){P[0]={index:0,id:'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',connected:true,mapping:'standard',timestamp:0,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0}))};const e=new Event('gamepadconnected');e.gamepad=P[0];dispatchEvent(e)},
 b(k,v){P[0].buttons[k]={pressed:v>.5,touched:v>0,value:v}},r(x,y){P[0].axes[2]=x;P[0].axes[3]=-y}}})()"""
# G: where the rules live. set: him with the ball and a man in front of him. want: the events that count. body: what the body button changes, and its controller button
GIVE="(()=>{const G=%s,B=G.%s;if(G.phase!=='live')return false;G.me=0;const m=G.P[0],e=G.P[%d];for(const p of G.P){p.stun=p.down=p.cd=p.dk=p.sk=0;p.kq=null}for(const q of G.P)if(q.t&&q!==e){q.x=q.x>0?9:-9;q.z=9}m.x=0;m.z=0;m.vx=0;m.vz=-3;m.f=Math.PI;m.en=1;e.x=.3;e.z=-2.4;e.vx=0;e.vz=2;Object.assign(B,{by:m,held:null,to:null,shot:null,vx:0,vy:0,vz:-3,x:0,z:-.5,y:%s});return true})()"
T={'hoops':dict(q='g=hoops&k=classic',G='.state().g',ready="G.turn===0&&!G.clear&&G.live&&!G.shot&&G.mode==='ball'&&G.A===G.P[G.me]&&!(G.A.busy>0)",want='cross hesi spin back euro fake drop',body="G.P[G.me].post",bt=6,set="(()=>{const G=G_,p=G.P[G.me];if(!(G.mode==='ball'&&G.turn===0&&G.live&&!G.clear&&!G.shot&&!G.eu&&G.A===p))return false;p.x=1;p.z=4;p.vx=p.vz=0;p.busy=p.stun=0;const q=G.B;q.x=.8;q.z=3.05;q.vx=q.vz=0;return true})()"),
 'one':dict(q='g=hoops&k=one',G='.state().g',ready="G.turn===0&&!G.shot&&!G.res&&!(G.A.busy>0)&&G.t>.6",want='cross hesi spin back fake'),
 'football':dict(q='g=football&k=classic&lv=1',G='.state().P',want='juke spin stiff truck dead'),
 'hockey':dict(q='g=hockey&k=classic&lv=1',G='.state().G',set=GIVE%('G_','puck',3,'0'),want='deke',body='G.P[0].sh>0',bt=6),
 'soccer':dict(q='g=soccer&k=classic&lv=1',G='.state().G',set=GIVE%('G_','ball',4,'.11'),want='skill',body='G.P[0].sh>0',bt=6),
 'boxing':dict(q='g=boxing&k=classic&lv=1',G='.state().G',set="(()=>{const G=G_;if(G.phase!=='fight')return false;const [m,e]=G.F;for(const f of G.F){f.act=f.q=f.slip=null;f.stun=f.down=f.cc=0;f.sta=1}m.x=-.4;m.z=0;e.x=.4;e.z=0;return true})()",want='throw',body='G.cl||G.F[0].cc>0',bt=4,keys=False),
 'baseball':dict(q='g=baseball&user=0',G='.state().g',want='',body=S+'.crew.HT.bu>.2',bt=6)}
def run(a):
    g,how=a;t=T[g];R=[];er=[]
    def ok(n,v):R.append((n,bool(v)))
    with sync_playwright() as p:
        b=p.chromium.launch(args=['--use-angle=d3d11','--ignore-gpu-blocklist'] if os.name=='nt' else []);cx=b.new_context(viewport={'width':390,'height':844} if how=='touch' else {'width':1280,'height':720},has_touch=how=='touch',is_mobile=how=='touch');pg=cx.new_page();pg.on('pageerror',lambda e:er.append(str(e)[:240]));pg.add_init_script(PADS)
        pg.route('**/*',lambda r:r.continue_() if '127.0.0.1' in r.request.url else r.abort());G=S+t['G'];cd=cx.new_cdp_session(pg)
        def until(js,ms=20000):
            try:pg.wait_for_function('(()=>{const G='+G+';return '+js+'})()',timeout=ms);return True
            except Exception:return False
        def flick(x,y):
            if how=='pad':pg.evaluate(f'PADS.r({x},{y})');pg.wait_for_timeout(90);pg.evaluate('PADS.r(0,0)')
            elif how=='keys':k='KeyL' if x>0 else 'KeyJ' if x<0 else 'KeyI' if y>0 else 'KeyK';pg.keyboard.press(k)
            else:
                X,Y=290,330;cd.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':X,'y':Y}]})
                for i in (1,2,3):cd.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':X+x*i*20,'y':Y-y*i*20}]})
                cd.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        def body(on):
            if how=='pad':pg.evaluate(f"PADS.b({t['bt']},{1 if on else 0})")
            elif how=='keys':(pg.keyboard.down if on else pg.keyboard.up)('KeyF')
            else:pg.evaluate("on=>{const e=document.querySelector('.a3pad.act4');if(e)e.dispatchEvent(new PointerEvent(on?'pointerdown':'pointerup',{bubbles:true,cancelable:true,pointerId:7,pointerType:'touch'}))}",on)
        try:
            pg.goto('http://127.0.0.1:8790/tests/game.html?q=0&'+t['q']);
            if g=='baseball':
                for _ in range(2):
                    try:pg.click('.a3go',timeout=4000);pg.wait_for_timeout(250)
                    except Exception:break
            pg.wait_for_function(f"!!({S}&&{S}.state&&{S}.t>1)",timeout=60000)
            if how=='pad':
                pg.evaluate('PADS.plug()');pg.wait_for_timeout(150);pg.evaluate('PADS.b(12,1)');pg.wait_for_timeout(80);pg.evaluate('PADS.b(12,0)')
            if g=='football':
                pg.wait_for_function(f"{S}.state().phase==='call'",timeout=30000);pg.evaluate(f"{S}.pickPlay('iz')");pg.wait_for_timeout(500)
                pg.wait_for_function(f"{S}.state().phase!=='call'",timeout=8000);pg.keyboard.press('Space') if how!='pad' else (pg.evaluate('PADS.b(0,1)'),pg.wait_for_timeout(80),pg.evaluate('PADS.b(0,0)'));until('G.handed',12000);pg.wait_for_timeout(250)
            if t['want']:
                pg.evaluate("t=>{window.__E=[];const G=window.__bfs3dCur"+t['G']+";const q=G.ev,o=q.push;q.push=function(...a){for(const e of a)window.__E.push(String(Array.isArray(e)?e[0]:e));return o.apply(q,a)}}");got=False
                for k in range(6):
                    if t.get('ready') and not until(t['ready'],30000):break
                    if t.get('set'):pg.wait_for_function(t['set'].replace('G_',G),timeout=30000)
                    if how=='keys' and t.get('keys') is False:pg.keyboard.press('KeyK')
                    else:flick([1,-1,1,-1,0,0][k],[0,0,0,0,1,-1][k])
                    try:pg.wait_for_function("w=>window.__E.some(e=>w.split(' ').includes(e))",arg=t['want'],timeout=700);got=True;break
                    except Exception:pass
                ok('a flick is a move'+('' if got else ' (heard '+pg.evaluate("[...new Set(window.__E)].join(' ')")[:120]+')'),got)
            if t.get('body') and 'bt' in t:
                got=False
                for _ in range(4):
                    if t.get('set'):pg.wait_for_function(t['set'].replace('G_',G),timeout=30000)
                    if g=='baseball':pg.wait_for_function(f"{S}.state().phase==='wait'",timeout=30000)
                    body(1);got=until(t['body'],1500);body(0)
                    if got:break
                    pg.wait_for_timeout(200)
                ok('the body button',got)
            f=pg.evaluate(S+'.t');pg.wait_for_timeout(700);ok('the game goes on',pg.evaluate(S+'.t')>f+.3)
        except Exception as e:er.append('TEST '+str(e)[:220])
        ok('no page errors',not er);b.close()
    return g,how,R,er
if __name__=='__main__':
    bad=0
    with ThreadPoolExecutor(4) as ex:
        for g,how,R,er in ex.map(run,[(g,h) for g in GAMES for h in ('keys','touch','pad')]):
            w=[n for n,v in R if not v];bad+=len(w);print(f'{"BAD" if w else "OK "}  {g:9s} {how:5s}',', '.join(w) if w else f'{len(R)} checks',er[:2] if er else '')
    print('ALL OK' if not bad else f'{bad} BAD');sys.exit(1 if bad else 0)
