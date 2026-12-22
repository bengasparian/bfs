# a contact sheet of one game while it plays itself: seq.py <game> <shots> <every ms> [quality] [phone|desk]
import sys,io
from PIL import Image
from playwright.sync_api import sync_playwright
g,n,ms=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]);q=sys.argv[4] if len(sys.argv)>4 else '1';ph=(sys.argv[5] if len(sys.argv)>5 else 'desk')=='phone'
vp={"width":390,"height":760} if ph else {"width":960,"height":560}
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]);pg=b.new_page(viewport=vp);er=[];pg.on("pageerror",lambda e:er.append(str(e)))
    pg.goto(f"http://127.0.0.1:8790/tests/game.html?g={g}&q={q}");pg.wait_for_selector('.a3go',timeout=90000);pg.wait_for_timeout(500);pg.click('.a3go');pg.evaluate('window.__bfs3dAuto=1')
    if g=='flappy': pg.add_script_tag(path='tests/flapbot.js');pg.evaluate('flapbot()')
    pg.wait_for_timeout(1500)
    F=[]
    for i in range(n): F.append(Image.open(io.BytesIO(pg.screenshot())).convert('RGB'));pg.wait_for_timeout(ms)
    c=4;w,h=F[0].size;s=.5 if not ph else .6;w2,h2=int(w*s),int(h*s);sh=Image.new('RGB',(c*w2,((n+c-1)//c)*h2))
    for i,f in enumerate(F): sh.paste(f.resize((w2,h2)),((i%c)*w2,(i//c)*h2))
    sh.save(f'/tmp/bfs_tests/seq_{g}.png');print(g,er[:2])
