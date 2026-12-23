# Lets the computer play every game against itself and looks at every body in every quarter of a second: no joint may be "not a number", nobody may
# vanish, shrink, sink through the floor or fly off, and the hitter in baseball may not swing before the pitch is thrown.
#   bodies.py [game ...]   (about 40 seconds each, three at a time)
import sys,os
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright
GAMES=sys.argv[1:] or ['football','hoops','oneone','hockey','soccer','boxing','baseball','mound','penalty']
Q={'oneone':'g=hoops&k=one&lv=2','baseball':'g=baseball&user=0','mound':'g=baseball&user=1','penalty':'g=penalty'}
# (penalties are only played online: somebody who shoots at the corners in turn, dives, and never leaves)
NET="""window.__cfg={k:'online',on:{seed:7,live(){},finish(){},duel:{name:'Test',sent:{},left:()=>false,shoot(r,q){this.sent[r]=q},mine(r){return this.sent[r]||null},shot:r=>[(r%2?1:-1)*2.4,1.1,.9,0].join(','),answer(){},reply:r=>[r%3===0?1:0,(r%2?1:-1)*2,1,.5,.1].join(',')}}}"""
LOOK="""()=>{const s=window.__bfs3dCur;if(!s||!s.alive)return null;const bad=[];let n=0;for(const h of s.hover()){const a=h.a;n++;const B=a.bones,hip=B.Hips||B.mixamorigHips||Object.values(B)[0];for(const k in B)if(B[k]&&B[k].matrixWorld&&B[k].matrixWorld.elements.some(x=>!Number.isFinite(x))){bad.push('joint '+k+' of a man doing '+(h.mv||'nothing'));break}
 const e=hip.matrixWorld.elements,o=a.obj.scale;if(e[13]<-.4||e[13]>9||Math.abs(e[12])>260||Math.abs(e[14])>260)bad.push('somebody is at '+[e[12],e[13],e[14]].map(x=>x.toFixed(1)));if(o.x<.6||o.x>1.6)bad.push('size '+o.x);let vis=false;a.obj.traverse(m=>{if(m.isMesh&&m.visible)vis=true});if(!vis)bad.push('nobody to see')}
 const c=s.camera;if([...c.position.toArray(),c.fov,...c.quaternion.toArray()].some(x=>!Number.isFinite(x)))bad.push('camera');const st=s.state?s.state():{};if(st.pt&&st.phase==='pitch'&&st.pt.t<-.3&&st.sw&&!st.sw.wait)bad.push('a swing before the pitch');return {n,t:s.t,bad}}"""
def run(g):
    with sync_playwright() as p:
        b=p.chromium.launch(args=['--use-angle=d3d11','--ignore-gpu-blocklist'] if os.name=='nt' else []);pg=b.new_page(viewport={'width':640,'height':360});er=[];pg.on('pageerror',lambda e:er.append(str(e)[:200]))
        if g=='penalty':pg.add_init_script(NET)
        pg.goto('http://127.0.0.1:8790/tests/game.html?'+Q.get(g,f'g={g}&k=classic&lv=3')+'&auto=2&q=1');bad={};n=0;t=0
        try:
            pg.wait_for_function("!!(window.__bfs3dCur&&window.__bfs3dCur.onFrame)",timeout=30000);pg.evaluate("window.__bfs3dFast=1")
            for _ in range(90):
                pg.wait_for_timeout(250);r=pg.evaluate(LOOK)
                if r is None:break
                n=max(n,r['n']);t=r['t']
                for x in r['bad']:bad[x[:60]]=bad.get(x[:60],0)+1
        except Exception as e:er.append('TEST '+str(e)[:200])
        b.close();return g,n,t,bad,er
if __name__=='__main__':
    with ThreadPoolExecutor(3) as ex:D=list(ex.map(run,GAMES))
    k=0
    for g,n,t,bad,er in D:
        f=bool(bad or er or not n);k+=f;print('BAD' if f else 'OK ',g,f'{n} men, {t:.0f} s of play',list(bad.items())[:4] or '',er[:2] or '',flush=True)
    print('ALL OK' if not k else f'{k} BAD');sys.exit(bool(k))
