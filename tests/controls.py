# plays each 3D game with real keys (a computer) and real thumb buttons (a phone, upright and sideways), and checks each way gets a shot off
# controls.py [game ...]
import sys,os
from playwright.sync_api import sync_playwright
er=[]
GAMES=sys.argv[1:] or ['hoops','derby','fieldgoal','penalty','shootout','flappy','bat','mound','football','boxing'];bad=0
def run(b,g,mode):
    o=dict(viewport={"width":1280,"height":720}) if mode=='keys' else dict(viewport={"width":390,"height":760} if mode=='phone' else {"width":780,"height":360},has_touch=True,is_mobile=True)
    cx=b.new_context(**o);cx.set_default_timeout(28000);pg=cx.new_page();global er;er=[];pg.on("pageerror",lambda e:er.append(str(e)));pg.on("console",lambda m:er.append(m.text[:300]) if m.type=="error" else None)
    pg.goto("http://127.0.0.1:8790/tests/game.html?"+({'bat':'g=baseball&user=0','mound':'g=baseball&user=1'}.get(g) or 'g='+g)+"&q=0");pg.wait_for_selector('.a3go',timeout=28000);pg.wait_for_timeout(300);pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}_intro.png')
    # the intro must fit: the Play button is on the screen or can be scrolled to
    if mode=='keys': pg.keyboard.press('Enter')
    else: pg.tap('.a3go')
    S='window.__bfs3dCur';pg.wait_for_function(f"!document.querySelector('.a3intro')");tm=lambda x:pg.wait_for_function(f"{S}&&{S}.t>{x}",timeout=25000)
    t=pg.evaluate(S+'.t');tm(t+1.7)
    down=lambda a='act':pg.keyboard.down('Space' if a=='act' else 'Shift') if mode=='keys' else pg.evaluate(f"document.querySelector('.a3pad.{a}').dispatchEvent(new PointerEvent('pointerdown',{{bubbles:true,pointerId:7}}))")
    up=lambda a='act':pg.keyboard.up('Space' if a=='act' else 'Shift') if mode=='keys' else pg.evaluate(f"document.querySelector('.a3pad.{a}').dispatchEvent(new PointerEvent('pointerup',{{bubbles:true,pointerId:7}}))")
    ch=lambda v:pg.wait_for_function(f"{S}.lastCharge.on&&{S}.lastCharge.value>={v}",timeout=25000)
    if g in('penalty','fieldgoal') and mode=='keys': pg.keyboard.down('ArrowRight');pg.wait_for_timeout(500);pg.keyboard.up('ArrowRight')
    if g=='hoops': down();ch(.86);pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}.png');up()
    elif g in('penalty','fieldgoal','shootout'):
        down();ch(.6);pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}.png');ch(.74);up()
        if g=='fieldgoal':pg.wait_for_timeout(400);down();up()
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
        pg.wait_for_function(f"{S}.state().phase=='pre'");down();up();pg.wait_for_function(f"{S}.state().P.t>.9",timeout=25000)
        if mode=='keys':pg.keyboard.down('Digit2');pg.wait_for_timeout(150);pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}.png');pg.keyboard.up('Digit2')
        else:
            pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}.png');q=pg.locator('.m3rec button').nth(1).bounding_box();pg.touchscreen.tap(q['x']+26,q['y']+26)
        pg.wait_for_function(f"{S}.state().P.air||{S}.state().P.done||{S}.state().P.res",timeout=8000);st=pg.evaluate(f"(()=>{{const P={S}.state().P;return [!!P.air,P.done&&P.done.k,P.res&&P.res.k]}})()")
        ok=not er and (st[0] or bool(st[1]) or st[2] in('inc','pbu','int'));print('OK ' if ok else 'BAD',g,mode,st,er[:2]);cx.close();return ok
    elif g=='boxing':      # a jab, a right hand and the guard, each from its own key or button; the fighter has to do what was pressed
        pg.wait_for_function(f"{S}.state().phase=='fight'",timeout=25000);G=S+'.state().G.F[0]';got=[]
        lab={'KeyJ':'JAB','KeyK':'RIGHT','KeyL':'HOOK','ShiftLeft':'BLOCK'}
        for k in ('KeyJ','KeyK','KeyL'):
            n=pg.evaluate(G+'.st.t')
            if mode=='keys':pg.keyboard.press(k)
            else:pg.evaluate("t=>{const b=[...document.querySelectorAll('.a3pad')].find(x=>x.textContent.trim()===t);for(const e of ['pointerdown','pointerup'])b.dispatchEvent(new PointerEvent(e,{bubbles:true,pointerId:7}))}",lab[k])
            try:pg.wait_for_function(f"{G}.st.t>{n}",timeout=6000);got.append(lab[k])
            except Exception:pass
            pg.wait_for_function(f"!{G}.act",timeout=9000)
        if mode=='keys':pg.keyboard.down('Space')
        else:pg.evaluate("()=>{const b=[...document.querySelectorAll('.a3pad')].find(x=>x.textContent.trim()==='BLOCK');b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:8}))}")
        try:pg.wait_for_function(f"{G}.blk>.6",timeout=6000);got.append('BLOCK')
        except Exception:pass
        pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}.png');ok=not er and len(got)==4;print('OK ' if ok else 'BAD',g,mode,got,er[:2]);cx.close();return ok
    elif g=='bat':
        pg.wait_for_function(f"{S}.state().phase=='pitch'&&{S}.state().pt&&{S}.state().pt.t>-.05",timeout=25000);pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}.png')
        if mode=='wide':pg.touchscreen.tap(380,190)
        else:down();up()
        pg.wait_for_timeout(2500)
    elif g=='derby':
        pg.wait_for_timeout(300);pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}.png')
        if mode=='keys':down();up()
        else:pg.touchscreen.tap(200,200)
    else:
        for _ in range(3):
            if mode=='keys':pg.keyboard.press('Space')
            else:pg.touchscreen.tap(200,200)
            pg.wait_for_timeout(150)
        pg.screenshot(path=f'/tmp/bfs_tests/ctl_{g}_{mode}.png')
    pg.wait_for_timeout(500);gr=pg.evaluate("(document.querySelector('.a3grade')||{}).innerText||''");st=pg.evaluate(f"({S}.state?{S}.state():{{}}).phase")
    ok=not er and (bool(gr) or g in('derby','flappy') and st!='ready');print('OK ' if ok else 'BAD',g,mode,repr(gr[:60]),st,er[:2]);cx.close();return ok
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
    for g in GAMES:
        for m in os.environ.get('MODES','keys phone wide').split():
            try: bad+=not run(b,g,m)
            except Exception as e: bad+=1;print('BAD',g,m,str(e)[:160],er[:2])
sys.exit(bad>0)
