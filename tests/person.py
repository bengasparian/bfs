# Every game played by a person, not by itself: real keys, pressed the way somebody who is trying things out would, for a while in each game.
#   python tests/person.py [seconds, default 45] [games ...]      (a server on 8790)
# It fails when anything stops being a real number (any joint of any man, the ball, the camera), when somebody who should be there is not drawn, when the picture
# goes black, or when the page reports an error. The other tests let the games play themselves, and two faults only a person met got past them: the
# batter was not there, and a jump shot of your own in three on three turned the screen black.
import sys,io,os,random,re
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageStat
from playwright.sync_api import sync_playwright
G={'bat':'baseball&user=0','mound':'baseball&user=1','three':'hoops&k=classic','one':'hoops&k=one','football':'football&k=classic','hockey':'hockey&k=classic','soccer':'soccer&k=classic','boxing':'boxing&k=classic','penalty':'penalty','flappy':'flappy'}
SEC=next((int(a) for a in sys.argv[1:] if a.isdigit()),45);ONLY=[a for a in sys.argv[1:] if not a.isdigit()] or list(G)
NET=re.search(r"^NET=('''|\"\"\"|')(.*?)\1",open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'bodies.py'),encoding='utf-8').read(),re.S|re.M).group(2)      # a stand-in opponent: penalties are only played online
LOOK='''()=>{const S=window.__bfs3dCur;if(!S||!S.scene)return {gone:1};const f=v=>isFinite(v),L=[],B=[];S.scene.traverse(n=>{if(n.__ath)L.push(n.__ath)});for(const a of L)for(const k in a.bones){const e=a.bones[k].matrixWorld.elements;if(!f(e[12])||!f(e[0])||!f(e[5])){B.push((a.k||'a man')+' '+k);break}}
 const c=S.camera.matrixWorld.elements;if(!f(c[12])||!f(c[13])||!f(c[14])||!f(c[0]))B.push('camera');if(S.ballIs&&S.ballIs[0]){const p=S.ballIs[0].position;if(!f(p.x)||!f(p.y)||!f(p.z))B.push('ball')}
 S.scene.traverse(n=>{if(n.isMesh&&!f(n.matrixWorld.elements[12]))B.push(n.name||'a thing')});const s=S.state?S.state():{};return {t:S.t,men:L.filter(a=>a.obj.visible).length,bad:[...new Set(B)].slice(0,4),ph:s.phase||'',batter:S.crew&&S.crew.batter?S.crew.batter.obj.visible&&f(S.crew.batter.bones.Head.matrixWorld.elements[12]):null}}'''
def go(g):
    try: return play(g)
    except Exception as e: return g,['stopped: '+str(e).split('\n')[0][:200]],0,0,[]
def play(g):
    R=random.Random(g+'7');bad=[];did={};ph=set();men=0
    with sync_playwright() as p:
        b=p.chromium.launch(args=['--use-angle=d3d11','--ignore-gpu-blocklist']);q=b.new_page(viewport={'width':960,'height':600});q.on('pageerror',lambda e:bad.append('error: '+str(e)[:160]))
        if g=='penalty':q.add_init_script(NET)
        q.goto(f'http://127.0.0.1:8790/tests/game.html?g={G[g]}&lv=2&q=1');q.wait_for_function("!!(document.querySelector('.a3go')||window.__bfs3dCur&&window.__bfs3dCur.onFrame)",timeout=90000);q.wait_for_timeout(2500);r=q.evaluate(LOOK);bad+=['before Play: '+', '.join(r['bad'])] if r.get('bad') else [];q.evaluate("document.querySelector('.a3go')?.click()");q.wait_for_function('window.__bfs3dCur&&window.__bfs3dCur.t>.3',timeout=90000)
        def see(what):
            nonlocal men
            r=q.evaluate(LOOK)
            if r.get('gone'): return False
            men=max(men,r['men']);ph.add(r['ph'])
            if r['bad']: bad.append(f"after {what} at {r['t']:.1f} s: {', '.join(r['bad'])}")
            if r['batter'] is False: bad.append(f"no batter at {r['t']:.1f} s ({r['ph']})")
            return True
        t0=q.evaluate('performance.now()');see('the start');n=0
        while not bad and (q.evaluate('performance.now()')-t0)/1000<SEC:
            n+=1
            for sel in ('.m3pl button','.a3go','[data-q=go]'):      # a play to call, a next round to start
                if R.random()<.7: q.evaluate("s=>{const L=[...document.querySelectorAll(s)].filter(b=>b.offsetParent&&!b.disabled);if(L.length)L[Math.floor(performance.now())%L.length].click()}",sel)
            d=R.sample(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'],R.choice([0,1,1,2]));[q.keyboard.down(k) for k in d]
            a=R.choice(['Space','Space','Space','Shift','KeyQ','KeyF','KeyI','KeyJ','KeyK','KeyL','Digit1','Digit2']);did[a]=did.get(a,0)+1;q.wait_for_timeout(R.choice([0,150,400]));q.keyboard.down(a);q.wait_for_timeout(R.choice([60,140,300,550,800,1100]));q.keyboard.up(a);q.wait_for_timeout(R.choice([40,250,600]));[q.keyboard.up(k) for k in d]
            if not see(a): break
            if n%6==0:
                s=ImageStat.Stat(Image.open(io.BytesIO(q.screenshot())).convert('L').crop((200,150,760,520)))
                if s.stddev[0]<3: bad.append(f'nothing in the picture after {a} (press {n})')
        b.close()
    return g,bad,n,men,sorted(x for x in ph if x)
if __name__=='__main__':
    with ThreadPoolExecutor(3) as ex: R=list(ex.map(go,ONLY))
    for g,bad,n,men,ph in R: print('BAD' if bad else 'ok ',f'{g}: {n} presses, {men} men, {" ".join(ph)}',bad[:3])
    sys.exit(any(r[1] for r in R))
