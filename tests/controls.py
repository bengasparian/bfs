# plays each 3D game with real keys (a computer) and real thumb buttons (a phone, upright and sideways), and checks each way gets a shot off
# controls.py [game ...]
import sys,os
from playwright.sync_api import sync_playwright
er=[]
GAMES=sys.argv[1:] or ['hoops','hockey','soccer','flappy','bat','mound','football','boxing'];bad=0
def run(b,g,mode):
    o=dict(viewport={"width":1280,"height":720}) if mode=='keys' else dict(viewport={"width":390,"height":760} if mode=='phone' else {"width":780,"height":360},has_touch=True,is_mobile=True)
    cx=b.new_context(**o);cx.set_default_timeout(90000);pg=cx.new_page();global er;er=[];pg.on("pageerror",lambda e:er.append(str(e)));pg.on("console",lambda m:er.append(m.text[:300]) if m.type=="error" else None)
    pg.goto("http://127.0.0.1:8790/tests/game.html?"+({'bat':'g=baseball&user=0','mound':'g=baseball&user=1'}.get(g) or 'g='+g)+"&q=0");pg.wait_for_selector('.a3go',timeout=90000);pg.wait_for_timeout(300);pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}_intro.png')
    # the intro must fit: the Play button is on the screen or can be scrolled to
    if mode=='keys': pg.keyboard.press('Enter')
    else: pg.tap('.a3go')
    S='window.__bfs3dCur';pg.wait_for_function(f"!document.querySelector('.a3intro')");tm=lambda x:pg.wait_for_function(f"{S}&&{S}.t>{x}",timeout=90000)
    t=pg.evaluate(S+'.t');tm(t+1.7)
    down=lambda a='act':pg.keyboard.down('Space' if a=='act' else 'Shift') if mode=='keys' else pg.evaluate(f"document.querySelector('.a3pad.{a}').dispatchEvent(new PointerEvent('pointerdown',{{bubbles:true,pointerId:7}}))")
    up=lambda a='act':pg.keyboard.up('Space' if a=='act' else 'Shift') if mode=='keys' else pg.evaluate(f"document.querySelector('.a3pad.{a}').dispatchEvent(new PointerEvent('pointerup',{{bubbles:true,pointerId:7}}))")
    ch=lambda v:pg.wait_for_function(f"{S}.lastCharge.on&&{S}.lastCharge.value>={v}",timeout=90000)
    if g in('soccer','hockey'):      # the ball is put at your man's feet; the pass button gives it to somebody, the shoot button has to get a shot away
        B='ball' if g=='soccer' else 'puck';G=S+'.state().G';pg.wait_for_function(f"{G}.phase=='live'||{G}.phase=='set'||{G}.phase=='face'",timeout=90000);got=[]
        if g=='soccer' and pg.evaluate(G+".phase")=='set':down('act2');pg.wait_for_timeout(120);up('act2')
        pg.wait_for_function(f"{G}.phase=='live'",timeout=40000)
        give=lambda z:pg.evaluate(f"z=>{{const G={G},B=G.{B},p=G.P[G.me];for(const q of G.P)if(q.t&&Math.hypot(q.x-p.x,q.z-z)<7)q.x=q.x>0?q.x-9:q.x+9;p.z=z;p.x=.5;p.vx=p.vz=0;p.f=Math.PI;p.cd=p.stun=p.down=0;Object.assign(B,{{by:p,held:null,to:null,shot:null,last:g=='soccer'?0:p,vx:0,vy:0,vz:0,x:p.x,z:p.z-.45,y:g=='soccer'?.11:0}})}}".replace("g=='soccer'",'true' if g=='soccer' else 'false'),z)
        give(0);down('act2');pg.wait_for_timeout(100);up('act2')
        try:pg.wait_for_function(f"{G}.{B}.by!=={G}.P[{G}.me]||{G}.{B}.t<1&&!{G}.{B}.by",timeout=5000);got.append('PASS')
        except Exception:pass
        pg.wait_for_function(f"{G}.phase=='live'",timeout=40000);give(-12 if g=='soccer' else -18);n=pg.evaluate(f"{G}.sh[0]");down();ch(.6);up();pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}.png')      # let go in the green: a picture taken during the hold can last seconds, and an overcooked shot goes over the net
        try:pg.wait_for_function(f"{G}.sh[0]>{n}",timeout=60000);got.append('SHOT')
        except Exception:pass
        ok=not er and len(got)==2;print('OK ' if ok else 'BAD',g,mode,got,er[:2],flush=True);cx.close();return ok
    if g=='hoops':
        G=S+'.state().g';pg.wait_for_function(f"{G}.turn===0&&!{G}.clear&&{G}.live&&!{G}.shot&&{G}.mode!='loose'",timeout=120000);down();ch(.5);pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}.png');ch(.8);up()
    elif g=='mound':
        if mode=='keys': pg.keyboard.press('Digit2');pg.keyboard.down('ArrowDown');pg.wait_for_timeout(250);pg.keyboard.up('ArrowDown')
        else: pg.tap('.bbpick button >> nth=1')
        down();ch(.55);pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}.png');ch(.8);up()
    elif g=='football':
        pg.wait_for_selector('.m3plays:not([hidden])')
        for _ in range(12):      # deal until there is a pass that isn't a screen on a card
            i=pg.evaluate("[...document.querySelectorAll('.m3pl button')].findIndex(b=>['slants','stick','hitches','smash','curls','dagger','verts','sail'].includes(b.dataset.p))")
            if i>=0:break
            pg.click('[data-a=deal]')
        pg.keyboard.press(f'Digit{i+1}') if mode=='keys' else pg.locator('.m3pl button').nth(i).tap()
        pg.wait_for_function(f"{S}.state().phase=='pre'");down();up();pg.wait_for_function(f"{S}.state().P.t>.9",timeout=90000)
        if mode=='keys':pg.keyboard.down('Digit2');pg.wait_for_timeout(150);pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}.png');pg.keyboard.up('Digit2')
        else:
            pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}.png');q=pg.locator('.m3rec button').nth(1).bounding_box();pg.touchscreen.tap(q['x']+26,q['y']+26)
        pg.wait_for_function(f"{S}.state().P.air||{S}.state().P.done||{S}.state().P.res",timeout=60000);st=pg.evaluate(f"(()=>{{const P={S}.state().P;return [!!P.air,P.done&&P.done.k,P.res&&P.res.k]}})()")
        ok=not er and (st[0] or bool(st[1]) or st[2] in('inc','pbu','int'));print('OK ' if ok else 'BAD',g,mode,st,er[:2]);cx.close();return ok
    elif g=='boxing':      # a jab, a right hand and the guard, each from its own key or button; the fighter has to do what was pressed
        pg.wait_for_function(f"{S}.state().phase=='fight'",timeout=90000);G=S+'.state().G.F[0]';got=[]
        lab={'KeyJ':'JAB','KeyK':'RIGHT','KeyL':'HOOK','ShiftLeft':'BLOCK'}
        for k in ('KeyJ','KeyK','KeyL'):
            n=pg.evaluate(G+'.st.t')
            if mode=='keys':pg.keyboard.press(k)
            else:pg.evaluate("t=>{const b=[...document.querySelectorAll('.a3pad')].find(x=>x.textContent.trim()===t);for(const e of ['pointerdown','pointerup'])b.dispatchEvent(new PointerEvent(e,{bubbles:true,pointerId:7}))}",lab[k])
            try:pg.wait_for_function(f"{G}.st.t>{n}",timeout=40000);got.append(lab[k])
            except Exception:pass
            pg.wait_for_function(f"!{G}.act",timeout=60000)
        if mode=='keys':pg.keyboard.down('Space')
        else:pg.evaluate("()=>{const b=[...document.querySelectorAll('.a3pad')].find(x=>x.textContent.trim()==='BLOCK');b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:8}))}")
        try:pg.wait_for_function(f"{G}.blk>.6",timeout=40000);got.append('BLOCK')
        except Exception:pass
        pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}.png');ok=not er and len(got)==4;print('OK ' if ok else 'BAD',g,mode,got,er[:2]);cx.close();return ok
    elif g=='bat':
        pg.wait_for_function(f"{S}.state().phase=='pitch'&&{S}.state().pt&&{S}.state().pt.t>-.05",timeout=90000);pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}.png')
        if mode=='wide':pg.touchscreen.tap(380,190)
        else:down();up()
        pg.wait_for_timeout(2500)
    else:
        for _ in range(3):
            if mode=='keys':pg.keyboard.press('Space')
            else:pg.touchscreen.tap(200,200)
            pg.wait_for_timeout(150)
        pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}.png')
    pg.wait_for_timeout(500);gr=pg.evaluate("(document.querySelector('.a3grade')||{}).innerText||''");st=pg.evaluate(f"({S}.state?{S}.state():{{}}).phase")
    ok=not er and (bool(gr) or g=='flappy' and st!='ready');print('OK ' if ok else 'BAD',g,mode,repr(gr[:60]),st,er[:2],flush=True);cx.close();return ok
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
    for g in GAMES:
        for m in os.environ.get('MODES','keys phone wide').split():
            try: bad+=not run(b,g,m)
            except Exception as e: bad+=1;print('BAD',g,m,str(e)[:160],er[:2])
            for c in b.contexts:c.close()      # a game left running slows the next one down
sys.exit(bad>0)
