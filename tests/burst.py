# close-ups through one moment of a game, frame by frame: burst.py <game> <from s> <to s> <x,y,w,h crop at 1280x720> [out] [frames] [quality]
# Times are the game's own clock after Play. Frames are read straight off the canvas as the game draws them.
import sys,io,base64
from PIL import Image
from playwright.sync_api import sync_playwright
g,t0,t1=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]);crop=[int(v) for v in sys.argv[4].split(',')];out=sys.argv[5] if len(sys.argv)>5 else g;n=int(sys.argv[6]) if len(sys.argv)>6 else 12;q=sys.argv[7] if len(sys.argv)>7 else '1'
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]);pg=b.new_page(viewport={"width":1280,"height":720});er=[];pg.on("pageerror",lambda e:er.append(str(e)));pg.on("console",lambda m:er.append(m.text[:300]) if m.type=="error" else None)
    pg.goto(f"http://127.0.0.1:8790/tests/game.html?g={g}&q={q}");pg.wait_for_selector('.a3go',timeout=28000);pg.click('.a3go')
    pg.evaluate('''([t0,t1,n,c])=>{window.__bfs3dAuto=1;const S=window.__bfs3dCur,z=S.t,F=window.__F=[],k=document.createElement('canvas');k.width=480;k.height=Math.round(480*c[3]/c[2]);const x=k.getContext('2d');let next=t0;
     const f=()=>{const t=S.t-z,V=S.renderer.domElement,r=V.width/1280;if(t>=next&&F.length<n){x.drawImage(V,c[0]*r,c[1]*r,c[2]*r,c[3]*r,0,0,k.width,k.height);x.fillStyle='#ff0';x.font='14px monospace';x.fillText(t.toFixed(2),6,16);F.push(k.toDataURL('image/jpeg',.9));next=t0+(t1-t0)*F.length/(n-1)}if(F.length<n)requestAnimationFrame(f)};requestAnimationFrame(f)}''',[t0,t1,n,crop])
    try: pg.wait_for_function(f'window.__F.length>={n}',timeout=42000)
    except Exception: print('only',pg.evaluate('window.__F.length'),'frames')
    F=[Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))) for u in pg.evaluate('window.__F')];h=F[0].height;o=Image.new('RGB',(1920,h*((len(F)+3)//4)))
    for i,f in enumerate(F):o.paste(f,((i%4)*480,(i//4)*h))
    o.save(f'/tmp/bfs_tests/burst_{out}.png');print(g,er[:3])
